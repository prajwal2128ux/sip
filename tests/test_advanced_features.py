"""
End-to-end pytest suite for PlagiCheck's 10 advanced academic integrity features.
"""

import io
import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.app import create_app
from backend.config import Config
from backend.models import User, db
from backend.security.auth import generate_jwt_tokens, hash_password


class TestAdvancedConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    MAIL_SUPPRESS_SEND = True


@pytest.fixture()
def client():
    app = create_app(TestAdvancedConfig)
    with app.app_context():
        db.create_all()
        student = User(
            name='Test Student',
            email='student_adv@university.edu',
            password_hash=hash_password('StrongPass123!'),
            role='Graduate Student',
            email_verified=True
        )
        teacher = User(
            name='Prof. Taylor',
            email='teacher_adv@university.edu',
            password_hash=hash_password('StrongPass123!'),
            role='Faculty / Researcher',
            email_verified=True
        )
        db.session.add_all([student, teacher])
        db.session.commit()

        student_token = generate_jwt_tokens(student.id, student.role)['access_token']
        teacher_token = generate_jwt_tokens(teacher.id, teacher.role)['access_token']

        yield app.test_client(), student_token, teacher_token
        db.session.remove()
        db.drop_all()


def _auth(token: str):
    return {'Authorization': f'Bearer {token}'}


def test_research_library_indexing_dedup_and_matching(client):
    test_client, student_token, _ = client

    paper_text = (
        "Quantum error correction relies on redundant physical qubits arranged in stabilizer codes. "
        "Surface codes achieve high fault tolerance thresholds on two-dimensional nearest-neighbor lattices. "
        "Logical error rates decrease exponentially as the code distance increases under realistic noise models."
    )
    res = test_client.post(
        '/api/v1/library/papers',
        json={
            'title': 'Fault-Tolerant Surface Codes',
            'authors': 'Fowler et al.',
            'publicationYear': 2023,
            'doi': '10.1103/PhysRevA.86.032324',
            'extractedText': paper_text
        },
        headers=_auth(student_token)
    )
    assert res.status_code == 201
    paper_id = res.get_json()['paper']['id']

    # Duplicate upload must be rejected (409)
    dup = test_client.post(
        '/api/v1/library/papers',
        json={'title': 'Duplicate Paper', 'extractedText': paper_text},
        headers=_auth(student_token)
    )
    assert dup.status_code == 409

    # Search library
    search = test_client.get('/api/v1/library/papers?q=Surface', headers=_auth(student_token))
    assert search.status_code == 200
    assert search.get_json()['total'] == 1

    # Submit student text matching indexed research paper + APA citations + AI phrasing
    submission_text = (
        "Quantum error correction relies on redundant physical qubits arranged in stabilizer codes. "
        "In today's fast-paced digital world, it is important to note that surface codes play a pivotal role. "
        "According to recent benchmarks (Smith, 2022), 92% of labs prefer modular decoders.\n\n"
        "References\n"
        "Jones, A. (2020). Uncited background study on lattice qubits."
    )
    analysis_res = test_client.post(
        '/api/v1/analyses',
        json={
            'title': 'Quantum Draft v1',
            'submittedText': submission_text,
            'includeResearchPapers': False
        },
        headers=_auth(student_token)
    )
    assert analysis_res.status_code == 201
    analysis = analysis_res.get_json()['analysis']

    # Feature 1 & 2: Matched against Research Paper Library
    assert analysis['similarityPercentage'] > 0
    assert len(analysis['sourceComparisons']) >= 1
    assert any('Fault-Tolerant Surface Codes' in s['sourceName'] for s in analysis['sources'])

    # Feature 3: AI Writing Analysis with uncertainty notice
    assert 'uncertaintyNotice' in analysis['aiAnalysis']
    assert analysis['aiAnalysis']['aiProbabilityPercentage'] > 0

    # Feature 4: Citation Checker (Smith 2022 missing ref, Jones 2020 uncited ref)
    cit = analysis['citationAnalysis']
    assert cit['formatDetected'] == 'APA'
    assert len(cit['missingReferences']) >= 1
    assert len(cit['uncitedReferences']) >= 1

    # Feature 5: Plagiarism Heatmap
    assert analysis['heatmapData']['totalPages'] >= 1
    assert len(analysis['heatmapData']['pages']) >= 1

    # Cleanup
    del_res = test_client.delete(f'/api/v1/library/papers/{paper_id}', headers=_auth(student_token))
    assert del_res.status_code == 200


def test_batch_checking_versions_teacher_rbac_and_certificates(client):
    test_client, student_token, teacher_token = client

    # Feature 6: Batch Document Checking (1 valid TXT, 1 invalid short TXT)
    valid_bytes = b"Academic integrity requires transparent attribution of external sources and rigorous peer review across all published manuscripts."
    short_bytes = b"Too short."
    batch_res = test_client.post(
        '/api/v1/batches',
        data={
            'title': 'Midterm Batch',
            'includeResearchPapers': 'false',
            'files': [
                (io.BytesIO(valid_bytes), 'essay1.txt'),
                (io.BytesIO(short_bytes), 'essay2.txt')
            ]
        },
        content_type='multipart/form-data',
        headers=_auth(student_token)
    )
    assert batch_res.status_code == 202
    batch = batch_res.get_json()['batch']
    assert batch['totalFiles'] == 2
    assert batch['completedFiles'] == 1
    assert batch['failedFiles'] == 1

    v1_id = next(i['analysisId'] for i in batch['items'] if i['status'] == 'COMPLETED')

    # Feature 9: Version Tracking & Comparison
    v2_res = test_client.post(
        '/api/v1/analyses',
        json={
            'title': 'Essay Revision',
            'parentAnalysisId': v1_id,
            'submittedText': 'Academic integrity requires transparent attribution of external sources and clear citation standards in every university submission.',
            'includeResearchPapers': False
        },
        headers=_auth(student_token)
    )
    assert v2_res.status_code == 201
    v2_id = v2_res.get_json()['analysis']['id']
    assert v2_res.get_json()['analysis']['versionNumber'] == 2

    versions_res = test_client.get(f'/api/v1/analyses/{v2_id}/versions', headers=_auth(student_token))
    assert versions_res.status_code == 200
    assert len(versions_res.get_json()['versions']) == 2

    cmp_res = test_client.get(f'/api/v1/analyses/compare?v1={v1_id}&v2={v2_id}', headers=_auth(student_token))
    assert cmp_res.status_code == 200
    assert 'diffLines' in cmp_res.get_json()['comparison']

    # Feature 8: Teacher Review RBAC (Student must receive 403)
    student_block = test_client.get('/api/v1/teacher/submissions', headers=_auth(student_token))
    assert student_block.status_code == 403

    teacher_list = test_client.get('/api/v1/teacher/submissions?student=Test', headers=_auth(teacher_token))
    assert teacher_list.status_code == 200
    assert len(teacher_list.get_json()['submissions']) >= 2

    review_res = test_client.post(
        f'/api/v1/teacher/submissions/{v2_id}/review',
        json={'reviewStatus': 'APPROVED', 'feedback': 'Clean revision with proper citations.'},
        headers=_auth(teacher_token)
    )
    assert review_res.status_code == 200
    assert review_res.get_json()['submission']['reviewStatus'] == 'APPROVED'

    # Student sees teacher feedback on their own analysis
    student_view = test_client.get(f'/api/v1/analyses/{v2_id}', headers=_auth(student_token))
    assert student_view.status_code == 200
    assert student_view.get_json()['analysis']['teacherFeedback'] == 'Clean revision with proper citations.'

    # Feature 10: Integrity Certificate Generation & Verification
    cert_res = test_client.post(
        '/api/v1/certificates/generate',
        json={'analysisId': v2_id},
        headers=_auth(student_token)
    )
    assert cert_res.status_code == 201
    cert = cert_res.get_json()['certificate']
    assert 'does NOT guarantee' in cert['scopeDisclaimer']

    verify_res = test_client.get(
        f"/api/v1/certificates/verify/{cert['certificateCode']}",
        headers=_auth(teacher_token)
    )
    assert verify_res.status_code == 200
    assert verify_res.get_json()['verified'] is True
