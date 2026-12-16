"""
PlagiCheck Academic Citation & Reference Verification Service
Supports APA, MLA, and IEEE citation formats:
- Detects in-text citations and bibliography/reference entries
- Identifies citations with missing reference entries
- Identifies uncited references in the bibliography
- Flags factual/quoted claims lacking nearby citations
"""

import re


APA_IN_TEXT_RE = re.compile(
    r'\(([A-Z][A-Za-z\-\'\u2019]+(?:\s+(?:&|and)\s+[A-Z][A-Za-z\-\'\u2019]+|\s+et\s+al\.)?),?\s*(19\d{2}|20\d{2}[a-z]?)(?:,\s*pp?\.\s*\d+(?:-\d+)?)?\)'
)
MLA_IN_TEXT_RE = re.compile(
    r'\(([A-Z][A-Za-z\-\'\u2019]+(?:\s+and\s+[A-Z][A-Za-z\-\'\u2019]+|\s+et\s+al\.)?)\s+(\d+(?:-\d+)?)\)'
)
IEEE_IN_TEXT_RE = re.compile(r'\[(\d+(?:\s*[-,\u2013]\s*\d+)*)\]')

REF_HEADER_RE = re.compile(
    r'^\s*(?:references|bibliography|works\s+cited|literature\s+cited)\s*:?\s*$',
    re.IGNORECASE | re.MULTILINE
)

CLAIM_SIGNAL_RE = re.compile(
    r'(?:\b\d+(?:\.\d+)?%|\baccording\s+to\b|\bstudies?\s+(?:show|found|demonstrated|indicate)\b|\bresearch\s+(?:shows|suggests|indicates)\b|\breported\s+that\b)',
    re.IGNORECASE
)


def _expand_ieee_numbers(bracket_content: str) -> list[str]:
    nums: list[str] = []
    for part in re.split(r'\s*,\s*', bracket_content.strip()):
        range_match = re.match(r'^(\d+)\s*[-\u2013]\s*(\d+)$', part)
        if range_match:
            start, end = int(range_match.group(1)), int(range_match.group(2))
            if 1 <= start <= end <= start + 50:
                nums.extend(str(n) for n in range(start, end + 1))
        elif part.isdigit():
            nums.append(part)
    return nums


def _extract_reference_entries(ref_text: str) -> list[dict]:
    entries: list[dict] = []
    lines = [ln.strip() for ln in ref_text.splitlines() if ln.strip()]
    for idx, line in enumerate(lines):
        if len(line) < 12:
            continue
        ieee_m = re.match(r'^\[(\d+)\]\s*(.+)$', line)
        if ieee_m:
            entries.append({
                'index': idx + 1,
                'key': ieee_m.group(1),
                'format': 'IEEE',
                'raw': line
            })
            continue

        year_m = re.search(r'\((19\d{2}|20\d{2}[a-z]?)\)', line)
        author_m = re.match(r'^([A-Z][A-Za-z\-\'\u2019]+)', line)
        key = ''
        fmt = 'APA' if year_m else 'MLA'
        if author_m and year_m:
            key = f"{author_m.group(1).lower()}:{year_m.group(1).lower()}"
        elif author_m:
            key = author_m.group(1).lower()
        entries.append({
            'index': idx + 1,
            'key': key,
            'author': author_m.group(1).lower() if author_m else '',
            'raw': line,
            'format': fmt
        })
    return entries


def check_citations_and_references(text: str) -> dict:
    """Analyze in-text citations, reference list consistency, and missing citations."""
    if not text or not text.strip():
        return {
            'formatDetected': 'None',
            'inTextCitationsCount': 0,
            'referencesCount': 0,
            'missingReferences': [],
            'uncitedReferences': [],
            'potentiallyMissingCitations': [],
            'issues': [],
            'suggestions': ['No document text available for citation verification.'],
            'score': 100.0
        }

    header_match = REF_HEADER_RE.search(text)
    if header_match:
        body_text = text[:header_match.start()]
        ref_text = text[header_match.end():]
    else:
        body_text = text
        ref_text = ''

    apa_hits = APA_IN_TEXT_RE.findall(body_text)
    mla_hits = MLA_IN_TEXT_RE.findall(body_text)
    ieee_hits = IEEE_IN_TEXT_RE.findall(body_text)

    ieee_keys: list[str] = []
    for h in ieee_hits:
        ieee_keys.extend(_expand_ieee_numbers(h))

    counts = {'APA': len(apa_hits), 'MLA': len(mla_hits), 'IEEE': len(ieee_keys)}
    non_zero = [k for k, v in counts.items() if v > 0]
    if len(non_zero) > 1:
        format_detected = f"Mixed ({', '.join(non_zero)})"
    elif len(non_zero) == 1:
        format_detected = non_zero[0]
    else:
        format_detected = 'None Detected'

    references = _extract_reference_entries(ref_text) if ref_text else []

    in_text_citations: list[dict] = []
    for author, year in apa_hits:
        lead = re.split(r'\s+', author.strip())[0].rstrip(',').lower()
        in_text_citations.append({'label': f"({author}, {year})", 'key': f"{lead}:{year.lower()}", 'author': lead, 'format': 'APA'})
    for author, page in mla_hits:
        lead = re.split(r'\s+', author.strip())[0].rstrip(',').lower()
        in_text_citations.append({'label': f"({author} {page})", 'key': lead, 'author': lead, 'format': 'MLA'})
    for num in ieee_keys:
        in_text_citations.append({'label': f"[{num}]", 'key': num, 'author': '', 'format': 'IEEE'})

    ref_keys = {r['key'] for r in references if r.get('key')}
    ref_authors = {r.get('author') for r in references if r.get('author')}

    missing_references: list[dict] = []
    matched_ref_keys: set[str] = set()
    for cit in in_text_citations:
        if cit['key'] in ref_keys or (cit['author'] and cit['author'] in ref_authors):
            matched_ref_keys.add(cit['key'])
            if cit['author']:
                matched_ref_keys.add(cit['author'])
        else:
            missing_references.append({
                'citation': cit['label'],
                'format': cit['format'],
                'reason': 'In-text citation has no matching entry in the References section.'
            })

    uncited_references: list[dict] = []
    for ref in references:
        r_key = ref.get('key', '')
        r_author = ref.get('author', '')
        if r_key not in matched_ref_keys and (not r_author or r_author not in matched_ref_keys):
            uncited_references.append({
                'entry': ref['raw'][:180],
                'format': ref.get('format', 'Unknown'),
                'reason': 'Reference entry is listed but not cited in the document body.'
            })

    # Detect sentences with statistical/factual claims or direct quotes lacking citations
    potentially_missing: list[dict] = []
    body_sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', body_text) if len(s.strip().split()) >= 7]
    for idx, sent in enumerate(body_sentences):
        has_citation = bool(APA_IN_TEXT_RE.search(sent) or MLA_IN_TEXT_RE.search(sent) or IEEE_IN_TEXT_RE.search(sent))
        if not has_citation and (CLAIM_SIGNAL_RE.search(sent) or ('"' in sent and sent.count('"') >= 2)):
            potentially_missing.append({
                'sentenceIndex': idx,
                'excerpt': sent[:180] + ('...' if len(sent) > 180 else ''),
                'reason': 'Contains statistical claim, study reference, or quotation without an in-text citation.'
            })

    issues: list[dict] = []
    if len(non_zero) > 1:
        issues.append({
            'severity': 'MEDIUM',
            'type': 'MIXED_CITATION_STYLE',
            'message': f"Multiple citation styles detected ({', '.join(non_zero)}). Standardize to a single format (APA, MLA, or IEEE)."
        })
    if in_text_citations and not header_match:
        issues.append({
            'severity': 'HIGH',
            'type': 'MISSING_REFERENCE_SECTION',
            'message': 'In-text citations were found, but no "References", "Bibliography", or "Works Cited" heading was detected.'
        })
    if missing_references:
        issues.append({
            'severity': 'HIGH',
            'type': 'MISSING_REFERENCE_ENTRIES',
            'message': f"{len(missing_references)} in-text citation(s) do not have corresponding reference entries."
        })
    if uncited_references:
        issues.append({
            'severity': 'LOW',
            'type': 'UNCITED_REFERENCES',
            'message': f"{len(uncited_references)} bibliography entry/entries are not cited in the body text."
        })
    if potentially_missing:
        issues.append({
            'severity': 'MEDIUM',
            'type': 'POTENTIALLY_MISSING_CITATIONS',
            'message': f"{len(potentially_missing)} sentence(s) contain factual claims or quotes without nearby citations."
        })

    suggestions: list[str] = []
    if not in_text_citations and not references:
        suggestions.append('Add formal in-text citations (APA, MLA, or IEEE) and a References section to support external claims.')
    if missing_references:
        suggestions.append('Add full bibliographic entries for every flagged in-text citation.')
    if uncited_references:
        suggestions.append('Remove uncited bibliography entries or cite them where relevant in the text.')
    if len(non_zero) > 1:
        suggestions.append('Convert all citations to one consistent academic style (APA 7th, MLA 9th, or IEEE).')
    if not issues:
        suggestions.append('All detected in-text citations and reference entries are consistent.')

    penalty = len(missing_references) * 12 + len(potentially_missing) * 6 + len(uncited_references) * 4 + (10 if len(non_zero) > 1 else 0)
    consistency_score = round(max(0.0, min(100.0, 100.0 - penalty)), 1)

    return {
        'formatDetected': format_detected,
        'inTextCitationsCount': len(in_text_citations),
        'referencesCount': len(references),
        'missingReferences': missing_references[:20],
        'uncitedReferences': uncited_references[:20],
        'potentiallyMissingCitations': potentially_missing[:15],
        'issues': issues,
        'suggestions': suggestions,
        'consistencyScore': consistency_score
    }
