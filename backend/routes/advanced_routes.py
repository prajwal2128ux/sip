"""
PlagiCheck Advanced Features API Routes
Implements:
- Feature 2: Research Paper Database (upload, extract, deduplicate, search, delete)
- Feature 6: Batch Document Checking (async ThreadPoolExecutor queue + polling)
- Feature 8: Teacher Review Dashboard (strict role-based access, filter, approve/flag/feedback)
- Feature 9: Document History & Version Tracking (version chains + diff comparison)
- Feature 10: Integrity Certificate Generation & Verification
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import difflib
from functools import wraps
import hashlib
import os
import uuid

from flask import Blueprint, current_app, g, jsonify, request
from backend.models import (
    Analysis,
    AnalysisSource,
    BatchItem,
    BatchJob,
    IntegrityCertificate,
    PlagiarismReport,
    ResearchPaper,
    User,
    db
)
from backend.security.file_validator import (
    FileValidationError,
    safe_extract_text,
    save_and_validate_upload
)
from backend.security.rbac import enforce_ownership, jwt_required_custom
from backend.services.nlp_engine import analyze_document_plagiarism

advanced_bp = Blueprint('advanced', __name__, url_prefix='/api/v1')
_batch_executor = ThreadPoolExecutor(max_workers=2)


def is_teacher_role(user: User) -> bool:
    role_lower = (user.role or '').lower()
    return any(k in role_lower for k in ('faculty', 'teacher', 'instructor', 'admin'))


def teacher_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        user = getattr(g, 'current_user', None)
        if not user:
            return jsonify({'success': False, 'error': 'Authentication required.'}), 401
        if not is_teacher_role(user):
            return jsonify({
                'success': False,
                'error': 'Access denied: Teacher or Faculty role required.'
            }), 403
        return f(*args, **kwargs)
    return decorated


# ==============================================================================
# FEATURE 2: RESEARCH PAPER DATABASE
# ==============================================================================

@advanced_bp.route('/library/papers', methods=['GET'])
@jwt_required_custom
def list_library_papers():
    q = (request.args.get('q') or '').strip()
    year = request.args.get('year', type=int)
    page = max(1, request.args.get('page', default=1, type=int))
    per_page = min(50, max(1, request.args.get('perPage', default=20, type=int)))

    query = ResearchPaper.query
    if q:
        like_pat = f"%{q}%"
        query = query.filter(
            db.or_(
                ResearchPaper.title.ilike(like_pat),
                ResearchPaper.authors.ilike(like_pat),
                ResearchPaper.doi.ilike(like_pat),
                ResearchPaper.extracted_text.ilike(like_pat)
            )
        )
    if year:
        query = query.filter(ResearchPaper.publication_year == year)

    total = query.count()
    papers = query.order_by(ResearchPaper.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()
    return jsonify({
        'success': True,
        'total': total,
        'page': page,
        'perPage': per_page,
        'papers': [p.to_dict(include_text=False) for p in papers]
    }), 200


@advanced_bp.route('/library/papers', methods=['POST'])
@jwt_required_custom
def upload_library_paper():
    title = ''
    authors = 'Unknown Authors'
    year = None
    journal = ''
    doi = ''
    extracted_text = ''

    if 'file' in request.files:
        uploaded_file = request.files['file']
        title = (request.form.get('title') or '').strip() or os.path.splitext(uploaded_file.filename or 'Untitled')[0]
        authors = (request.form.get('authors') or '').strip() or 'Unknown Authors'
        year_raw = request.form.get('publicationYear')
        year = int(year_raw) if year_raw and str(year_raw).isdigit() else None
        journal = (request.form.get('journal') or '').strip()
        doi = (request.form.get('doi') or '').strip()

        try:
            dest_path, _, _ = save_and_validate_upload(
                uploaded_file,
                current_app.config['UPLOAD_FOLDER'],
                max_size_bytes=current_app.config['MAX_CONTENT_LENGTH']
            )
            _, ext = os.path.splitext(uploaded_file.filename.lower())
            extracted_text = safe_extract_text(dest_path, ext)
        except FileValidationError as e:
            return jsonify({'success': False, 'error': str(e)}), 400
    else:
        data = request.get_json(silent=True) or {}
        title = str(data.get('title', '')).strip()
        authors = str(data.get('authors', '')).strip() or 'Unknown Authors'
        year = data.get('publicationYear')
        journal = str(data.get('journal', '')).strip()
        doi = str(data.get('doi', '')).strip()
        extracted_text = str(data.get('extractedText', '')).strip()

    if not title or len(extracted_text.split()) < 10:
        return jsonify({
            'success': False,
            'error': 'Paper title and at least 10 words of extracted text are required.'
        }), 400

    normalized_for_hash = ' '.join(extracted_text.lower().split())
    file_hash = hashlib.sha256(normalized_for_hash.encode('utf-8')).hexdigest()

    existing = ResearchPaper.query.filter_by(file_hash=file_hash).first()
    if existing:
        return jsonify({
            'success': False,
            'error': f"Duplicate document detected: already indexed as '{existing.title}' (ID #{existing.id}).",
            'existingPaper': existing.to_dict(include_text=False)
        }), 409

    paper = ResearchPaper(
        title=title[:512],
        authors=authors[:512],
        publication_year=int(year) if year else None,
        journal=journal[:255] if journal else None,
        doi=doi[:128] if doi else None,
        file_hash=file_hash,
        extracted_text=extracted_text,
        word_count=len(extracted_text.split()),
        uploaded_by=g.current_user.id
    )
    db.session.add(paper)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Research paper extracted and indexed successfully.',
        'paper': paper.to_dict(include_text=False)
    }), 201


@advanced_bp.route('/library/papers/<int:paper_id>', methods=['DELETE'])
@jwt_required_custom
def delete_library_paper(paper_id: int):
    paper = db.session.get(ResearchPaper, paper_id)
    if not paper:
        return jsonify({'success': False, 'error': 'Research paper not found.'}), 404
    if paper.uploaded_by != g.current_user.id and not is_teacher_role(g.current_user):
        return jsonify({'success': False, 'error': 'Unauthorized to delete this paper.'}), 403
    db.session.delete(paper)
    db.session.commit()
    return jsonify({'success': True, 'message': 'Research paper removed from index.'}), 200


# ==============================================================================
# FEATURE 6: BATCH DOCUMENT CHECKING
# ==============================================================================

def _process_batch_worker(app, batch_id: int, item_payloads: list[dict], user_id: int, include_research: bool):
    with app.app_context():
        batch = db.session.get(BatchJob, batch_id)
        if not batch:
            return

        library_papers = ResearchPaper.query.order_by(ResearchPaper.created_at.desc()).limit(100).all()
        indexed_papers = [p.to_dict(include_text=True) for p in library_papers]
        prior = Analysis.query.filter_by(user_id=user_id).order_by(Analysis.created_at.desc()).limit(25).all()
        existing_docs = [{'id': a.id, 'title': a.title, 'text': a.submitted_text} for a in prior]

        for entry in item_payloads:
            item = db.session.get(BatchItem, entry['itemId'])
            if not item:
                continue
            if entry.get('error'):
                item.status = 'FAILED'
                item.error_message = entry['error']
                batch.failed_files += 1
                db.session.commit()
                continue

            item.status = 'PROCESSING'
            db.session.commit()

            try:
                text = entry['text']
                nlp_result = analyze_document_plagiarism(
                    text,
                    existing_docs=existing_docs,
                    include_research_papers=include_research,
                    indexed_papers=indexed_papers
                )
                extra_payload = {
                    'matches': nlp_result.get('matches', []),
                    'researchPaperMatches': nlp_result.get('researchPaperMatches', []),
                    'researchSourceStatuses': nlp_result.get('researchSourceStatuses', []),
                    'papersCheckedCount': nlp_result.get('papersCheckedCount', 0),
                    'exactMatchPercentage': nlp_result.get('exactMatchPercentage', 0.0),
                    'paraphrasedMatchPercentage': nlp_result.get('paraphrasedMatchPercentage', 0.0),
                    'matchingSourcesCount': nlp_result.get('matchingSourcesCount', 0),
                    'sourcesCheckedCount': nlp_result.get('sourcesCheckedCount', 0),
                    'fullTextPapersCount': nlp_result.get('fullTextPapersCount', 0),
                    'verificationStatus': nlp_result.get('verificationStatus', 'NO_MATCH_IN_CHECKED_SOURCES'),
                    'aiAnalysis': nlp_result.get('aiAnalysis'),
                    'citationAnalysis': nlp_result.get('citationAnalysis'),
                    'heatmapData': nlp_result.get('heatmapData'),
                    'sourceComparisons': nlp_result.get('sourceComparisons', [])
                }
                analysis = Analysis(
                    user_id=user_id,
                    title=entry['fileName'][:255],
                    submitted_text=text,
                    word_count=nlp_result['wordCount'],
                    character_count=nlp_result['characterCount'],
                    sentence_count=nlp_result['sentenceCount'],
                    similarity_percentage=nlp_result['similarityPercentage'],
                    research_similarity=nlp_result.get('researchPaperSimilarity', 0.0),
                    web_similarity=nlp_result.get('webSimilarity', 0.0),
                    database_similarity=nlp_result.get('databaseSimilarity', 0.0),
                    originality_percentage=nlp_result['originalityPercentage'],
                    ai_probability_percentage=nlp_result['aiProbabilityPercentage'],
                    human_percentage=nlp_result['humanPercentage'],
                    ai_verdict=nlp_result['aiVerdict'],
                    risk_level=nlp_result['riskLevel'],
                    processing_time_ms=nlp_result['processingTimeMs'],
                    batch_id=batch_id,
                    extra_data=extra_payload
                )
                db.session.add(analysis)
                db.session.flush()

                for src in nlp_result.get('sources', []):
                    db.session.add(AnalysisSource(
                        analysis_id=analysis.id,
                        source_name=src['sourceName'][:255],
                        source_url=src['sourceUrl'][:512],
                        matched_text=src['matchedText'],
                        match_percentage=src['matchPercentage'],
                        matched_phrases_count=src.get('matchedPhrasesCount', 1)
                    ))

                report_code = f"PC-2026-{uuid.uuid4().hex[:8].upper()}"
                db.session.add(PlagiarismReport(
                    analysis_id=analysis.id,
                    report_code=report_code,
                    report_data={
                        'title': analysis.title,
                        'wordCount': analysis.word_count,
                        'similarityPercentage': analysis.similarity_percentage,
                        'originalityPercentage': analysis.originality_percentage,
                        'aiProbabilityPercentage': analysis.ai_probability_percentage,
                        'riskLevel': analysis.risk_level,
                        'sources': nlp_result.get('sources', []),
                        'aiAnalysis': nlp_result.get('aiAnalysis'),
                        'citationAnalysis': nlp_result.get('citationAnalysis'),
                        'heatmapData': nlp_result.get('heatmapData')
                    },
                    summary_text=f"Batch analysis of '{analysis.title}' ({analysis.similarity_percentage}% similarity)."
                ))

                item.status = 'COMPLETED'
                item.analysis_id = analysis.id
                item.similarity_percentage = analysis.similarity_percentage
                batch.completed_files += 1
                db.session.commit()
            except Exception as exc:
                db.session.rollback()
                batch = db.session.get(BatchJob, batch_id)
                item = db.session.get(BatchItem, entry['itemId'])
                if item and batch:
                    item.status = 'FAILED'
                    item.error_message = str(exc)[:300]
                    batch.failed_files += 1
                    db.session.commit()

        batch = db.session.get(BatchJob, batch_id)
        if batch:
            batch.status = 'PARTIAL' if batch.failed_files > 0 and batch.completed_files > 0 else (
                'FAILED' if batch.failed_files == batch.total_files else 'COMPLETED'
            )
            db.session.commit()


@advanced_bp.route('/batches', methods=['POST'])
@jwt_required_custom
def create_batch():
    files = request.files.getlist('files')
    if not files:
        return jsonify({'success': False, 'error': 'Please upload at least one PDF, DOCX, or TXT file.'}), 400
    if len(files) > 20:
        return jsonify({'success': False, 'error': 'Maximum 20 files per batch.'}), 400

    title = (request.form.get('title') or '').strip() or f"Batch Check ({len(files)} files)"
    include_research = (request.form.get('includeResearchPapers', 'false').lower() == 'true')

    batch = BatchJob(user_id=g.current_user.id, title=title[:255], total_files=len(files), status='PROCESSING')
    db.session.add(batch)
    db.session.flush()

    item_payloads = []
    for f in files:
        fname = f.filename or 'Untitled'
        item = BatchItem(batch_id=batch.id, file_name=fname[:255], status='PENDING')
        db.session.add(item)
        db.session.flush()

        try:
            dest_path, _, _ = save_and_validate_upload(
                f,
                current_app.config['UPLOAD_FOLDER'],
                max_size_bytes=current_app.config['MAX_CONTENT_LENGTH']
            )
            _, ext = os.path.splitext(fname.lower())
            text = safe_extract_text(dest_path, ext)
            if len(text.split()) < 10:
                raise FileValidationError('Extracted text must contain at least 10 words.')
            item_payloads.append({'itemId': item.id, 'fileName': fname, 'text': text})
        except FileValidationError as e:
            item_payloads.append({'itemId': item.id, 'fileName': fname, 'error': str(e)})
        except Exception:
            item_payloads.append({'itemId': item.id, 'fileName': fname, 'error': 'Failed to extract document text.'})

    db.session.commit()

    app_obj = current_app._get_current_object()
    if app_obj.config.get('TESTING'):
        _process_batch_worker(app_obj, batch.id, item_payloads, g.current_user.id, include_research)
    else:
        _batch_executor.submit(_process_batch_worker, app_obj, batch.id, item_payloads, g.current_user.id, include_research)

    db.session.refresh(batch)
    return jsonify({
        'success': True,
        'batch': batch.to_dict(include_items=True)
    }), 202


@advanced_bp.route('/batches', methods=['GET'])
@jwt_required_custom
def list_batches():
    batches = BatchJob.query.filter_by(user_id=g.current_user.id).order_by(BatchJob.created_at.desc()).limit(25).all()
    return jsonify({'success': True, 'batches': [b.to_dict(include_items=True) for b in batches]}), 200


@advanced_bp.route('/batches/<int:batch_id>', methods=['GET'])
@jwt_required_custom
@enforce_ownership(BatchJob, id_param='batch_id', user_fk_attr='user_id')
def get_batch(batch_id: int):
    return jsonify({'success': True, 'batch': g.resource.to_dict(include_items=True)}), 200


# ==============================================================================
# FEATURE 8: TEACHER REVIEW DASHBOARD
# ==============================================================================

@advanced_bp.route('/teacher/submissions', methods=['GET'])
@jwt_required_custom
@teacher_required
def list_teacher_submissions():
    student_q = (request.args.get('student') or '').strip()
    status_q = (request.args.get('status') or '').strip()
    min_sim = request.args.get('minSimilarity', type=float)
    max_sim = request.args.get('maxSimilarity', type=float)
    date_from = (request.args.get('dateFrom') or '').strip()
    date_to = (request.args.get('dateTo') or '').strip()

    query = db.session.query(Analysis, User).join(User, Analysis.user_id == User.id)
    if student_q:
        like_pat = f"%{student_q}%"
        query = query.filter(db.or_(User.name.ilike(like_pat), User.email.ilike(like_pat), Analysis.title.ilike(like_pat)))
    if status_q:
        query = query.filter(Analysis.review_status == status_q)
    if min_sim is not None:
        query = query.filter(Analysis.similarity_percentage >= min_sim)
    if max_sim is not None:
        query = query.filter(Analysis.similarity_percentage <= max_sim)
    if date_from:
        try:
            dt_from = datetime.fromisoformat(date_from)
            query = query.filter(Analysis.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.fromisoformat(date_to)
            query = query.filter(Analysis.created_at <= dt_to)
        except ValueError:
            pass

    rows = query.order_by(Analysis.created_at.desc()).limit(100).all()
    submissions = []
    for analysis, owner in rows:
        item = analysis.to_dict(include_sources=False)
        item['studentName'] = owner.name
        item['studentEmail'] = owner.email
        item['studentRole'] = owner.role
        submissions.append(item)

    return jsonify({'success': True, 'submissions': submissions}), 200


@advanced_bp.route('/teacher/submissions/<int:analysis_id>', methods=['GET'])
@jwt_required_custom
@teacher_required
def get_teacher_submission_detail(analysis_id: int):
    analysis = db.session.get(Analysis, analysis_id)
    if not analysis:
        return jsonify({'success': False, 'error': 'Submission not found.'}), 404
    owner = db.session.get(User, analysis.user_id)
    data = analysis.to_dict(include_sources=True)
    data['studentName'] = owner.name if owner else 'Unknown'
    data['studentEmail'] = owner.email if owner else ''
    return jsonify({'success': True, 'submission': data}), 200


@advanced_bp.route('/teacher/submissions/<int:analysis_id>/review', methods=['POST'])
@jwt_required_custom
@teacher_required
def review_submission(analysis_id: int):
    analysis = db.session.get(Analysis, analysis_id)
    if not analysis:
        return jsonify({'success': False, 'error': 'Submission not found.'}), 404

    data = request.get_json(silent=True) or {}
    new_status = str(data.get('reviewStatus', '')).strip().upper()
    feedback = str(data.get('feedback', '')).strip()

    if new_status not in {'APPROVED', 'FLAGGED', 'REVISION_REQUESTED', 'PENDING_REVIEW'}:
        return jsonify({'success': False, 'error': 'Invalid review status.'}), 400

    analysis.review_status = new_status
    analysis.teacher_feedback = feedback or None
    analysis.reviewed_by = g.current_user.id
    analysis.reviewed_at = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Submission marked as {new_status}.",
        'submission': analysis.to_dict(include_sources=False)
    }), 200


# ==============================================================================
# FEATURE 9: DOCUMENT HISTORY & VERSION TRACKING
# ==============================================================================

@advanced_bp.route('/analyses/<int:analysis_id>/versions', methods=['GET'])
@jwt_required_custom
@enforce_ownership(Analysis, id_param='analysis_id', user_fk_attr='user_id')
def list_analysis_versions(analysis_id: int):
    current = g.resource
    # Walk up to root parent
    root = current
    visited = {root.id}
    while root.parent_analysis_id and root.parent_analysis_id not in visited:
        parent = db.session.get(Analysis, root.parent_analysis_id)
        if not parent or parent.user_id != g.current_user.id:
            break
        root = parent
        visited.add(root.id)

    # Collect chain downward via BFS
    chain = [root]
    queue = [root.id]
    seen = {root.id}
    while queue:
        pid = queue.pop(0)
        children = Analysis.query.filter_by(user_id=g.current_user.id, parent_analysis_id=pid).order_by(Analysis.created_at.asc()).all()
        for ch in children:
            if ch.id not in seen:
                seen.add(ch.id)
                chain.append(ch)
                queue.append(ch.id)

    chain.sort(key=lambda a: (a.version_number or 1, a.created_at))
    versions = []
    for idx, ver in enumerate(chain):
        prev_sim = chain[idx - 1].similarity_percentage if idx > 0 else ver.similarity_percentage
        versions.append({
            'id': ver.id,
            'title': ver.title,
            'versionNumber': ver.version_number or 1,
            'similarityPercentage': round(ver.similarity_percentage, 2),
            'similarityDelta': round(ver.similarity_percentage - prev_sim, 2) if idx > 0 else 0.0,
            'aiProbabilityPercentage': round(ver.ai_probability_percentage, 2),
            'wordCount': ver.word_count,
            'reviewStatus': ver.review_status or 'PENDING_REVIEW',
            'createdAt': ver.created_at.isoformat() if ver.created_at else None
        })

    return jsonify({'success': True, 'versions': versions}), 200


@advanced_bp.route('/analyses/compare', methods=['GET'])
@jwt_required_custom
def compare_analysis_versions():
    v1_id = request.args.get('v1', type=int)
    v2_id = request.args.get('v2', type=int)
    if not v1_id or not v2_id:
        return jsonify({'success': False, 'error': 'Both v1 and v2 analysis IDs are required.'}), 400

    v1 = db.session.get(Analysis, v1_id)
    v2 = db.session.get(Analysis, v2_id)
    if not v1 or not v2:
        return jsonify({'success': False, 'error': 'One or both versions were not found.'}), 404

    if (v1.user_id != g.current_user.id or v2.user_id != g.current_user.id) and not is_teacher_role(g.current_user):
        return jsonify({'success': False, 'error': 'Unauthorized to compare these analyses.'}), 403

    lines1 = v1.submitted_text.splitlines()
    lines2 = v2.submitted_text.splitlines()
    diff_lines = list(difflib.unified_diff(lines1, lines2, fromfile=f"v{v1.version_number or 1}", tofile=f"v{v2.version_number or 1}", lineterm=''))

    return jsonify({
        'success': True,
        'comparison': {
            'v1': {'id': v1.id, 'title': v1.title, 'versionNumber': v1.version_number or 1, 'similarityPercentage': round(v1.similarity_percentage, 2), 'wordCount': v1.word_count},
            'v2': {'id': v2.id, 'title': v2.title, 'versionNumber': v2.version_number or 1, 'similarityPercentage': round(v2.similarity_percentage, 2), 'wordCount': v2.word_count},
            'similarityDelta': round(v2.similarity_percentage - v1.similarity_percentage, 2),
            'diffLines': diff_lines[:200]
        }
    }), 200


# ==============================================================================
# FEATURE 10: INTEGRITY CERTIFICATE GENERATION & VERIFICATION
# ==============================================================================

SCOPE_LIMITATION_NOTICE = (
    'Scope & Limitations: This certificate confirms only the similarity and linguistic check results '
    'observed against indexed web references, local repository records, and accessible open-access '
    'academic sources at the time of verification. A low similarity score does NOT guarantee '
    'absolute originality or absence of overlap with paywalled, offline, or unindexed publications.'
)


@advanced_bp.route('/certificates/generate', methods=['POST'])
@jwt_required_custom
def generate_certificate():
    data = request.get_json(silent=True) or {}
    analysis_id = data.get('analysisId')
    if not analysis_id:
        return jsonify({'success': False, 'error': 'analysisId is required.'}), 400

    analysis = db.session.get(Analysis, int(analysis_id))
    if not analysis:
        return jsonify({'success': False, 'error': 'Analysis not found.'}), 404
    if analysis.user_id != g.current_user.id and not is_teacher_role(g.current_user):
        return jsonify({'success': False, 'error': 'Unauthorized to generate certificate for this analysis.'}), 403

    existing = IntegrityCertificate.query.filter_by(analysis_id=analysis.id).first()
    if existing:
        return jsonify({'success': True, 'certificate': existing.to_dict()}), 200

    owner = db.session.get(User, analysis.user_id)
    cert_code = f"CERT-PC-{uuid.uuid4().hex[:10].upper()}"
    cert = IntegrityCertificate(
        analysis_id=analysis.id,
        user_id=analysis.user_id,
        certificate_code=cert_code,
        document_title=analysis.title,
        owner_name=owner.name if owner else g.current_user.name,
        owner_email=owner.email if owner else g.current_user.email,
        similarity_percentage=analysis.similarity_percentage,
        originality_percentage=analysis.originality_percentage,
        ai_probability_percentage=analysis.ai_probability_percentage,
        scope_disclaimer=SCOPE_LIMITATION_NOTICE
    )
    db.session.add(cert)
    db.session.commit()

    return jsonify({'success': True, 'certificate': cert.to_dict()}), 201


@advanced_bp.route('/certificates/verify/<string:code>', methods=['GET'])
def verify_certificate(code: str):
    """Public QR-code certificate authenticity check (redacts owner email for unauthenticated callers)."""
    cert = IntegrityCertificate.query.filter_by(certificate_code=code.strip().upper()).first()
    if not cert:
        return jsonify({'success': False, 'verified': False, 'error': 'Certificate code not found. This certificate may be invalid or fake.'}), 404

    payload = cert.to_dict()
    from backend.security.rbac import get_token_from_request
    from backend.security.auth import decode_jwt_token
    is_privileged = False
    token = get_token_from_request()
    if token:
        try:
            tok = decode_jwt_token(token)
            if tok.get('type') == 'access':
                viewer = db.session.get(User, int(tok.get('sub')))
                if viewer and (viewer.id == cert.user_id or is_teacher_role(viewer)):
                    is_privileged = True
        except Exception:
            pass

    if not is_privileged:
        payload['ownerEmail'] = ''

    return jsonify({
        'success': True,
        'verified': True,
        'certificate': payload
    }), 200
