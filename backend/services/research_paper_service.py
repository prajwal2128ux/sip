"""
PlagiCheck - Academic & Research Paper Plagiarism Detection Service
Queries OpenAlex, Crossref, Semantic Scholar, Europe PMC, and arXiv APIs,
retrieves legally accessible open-access full text (Europe PMC XML & OA PDFs),
and performs multi-algorithm (Exact, N-gram, TF-IDF Cosine, and Semantic LSA/Char-gram)
paragraph- and sentence-level plagiarism detection.
"""

from concurrent.futures import ThreadPoolExecutor, as_completed
import html
import io
import json
import logging
import math
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

from flask import current_app
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity as sklearn_cosine

logger = logging.getLogger('security_audit')

_CACHE_LOCK = threading.Lock()
_QUERY_CACHE: dict[str, tuple[float, dict]] = {}
_FULLTEXT_CACHE: dict[str, tuple[float, str]] = {}
_MAX_CACHE_ENTRIES = 200

DOI_REGEX = re.compile(r'\b(10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)\b')

STOP_WORDS = {
    'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are',
    'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but',
    'by', 'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for',
    'from', 'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'him', 'his',
    'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'me', 'more', 'most',
    'my', 'myself', 'no', 'nor', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our',
    'ours', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that',
    'the', 'their', 'theirs', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through',
    'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
    'which', 'while', 'who', 'whom', 'why', 'with', 'would', 'you', 'your', 'yours'
}


def _normalize(text: str) -> str:
    text = text.lower()
    text = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', text)
    text = re.sub(r'[^\w\s]', ' ', text)
    return re.sub(r'\s+', ' ', text).strip()


def _tokenize(text: str, remove_stopwords: bool = False) -> list[str]:
    norm = _normalize(text)
    if not norm:
        return []
    words = norm.split(' ')
    if remove_stopwords:
        return [w for w in words if len(w) > 2 and w not in STOP_WORDS]
    return words


def _ngrams(tokens: list[str], n: int) -> set[tuple]:
    if len(tokens) < n:
        return set()
    return set(tuple(tokens[i:i + n]) for i in range(len(tokens) - n + 1))


def _jaccard(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union > 0 else 0.0


def _cosine(tokens1: list[str], tokens2: list[str]) -> float:
    if not tokens1 or not tokens2:
        return 0.0
    tf1: dict[str, int] = {}
    for t in tokens1:
        tf1[t] = tf1.get(t, 0) + 1
    tf2: dict[str, int] = {}
    for t in tokens2:
        tf2[t] = tf2.get(t, 0) + 1
    dot = sum(tf1[t] * tf2[t] for t in set(tf1) & set(tf2))
    mag1 = math.sqrt(sum(v * v for v in tf1.values()))
    mag2 = math.sqrt(sum(v * v for v in tf2.values()))
    return (dot / (mag1 * mag2)) if (mag1 > 0 and mag2 > 0) else 0.0


_ABBREV_DOT_RE = re.compile(
    r'\b(?:Dr|Prof|Mr|Mrs|Ms|Sr|Jr|St|Fig|Figs|Eq|Eqs|Vol|No|pp|vs|al|e\.g|i\.e|U\.S|Inc|Ltd|etc)\.',
    re.IGNORECASE
)
_INITIAL_DOT_RE = re.compile(r'\b([A-Z])\.(?=\s+[A-Z][a-z])')


def _split_sentences(text: str) -> list[str]:
    cleaned = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', text.strip())
    cleaned = re.sub(r'\s*\n\s*', ' ', cleaned)
    if not cleaned:
        return []
    # Temporarily mask academic abbreviations and initials before splitting on sentence terminators
    masked = _ABBREV_DOT_RE.sub(lambda m: m.group(0).replace('.', '<DOT>'), cleaned)
    masked = _INITIAL_DOT_RE.sub(r'\1<DOT>', masked)
    raw = re.split(r'(?:(?<=[.!?])|(?<=[.!?]["\'\)\]]))\s+(?=[A-Z0-9"\'\(\[])', masked)
    sentences = [s.replace('<DOT>', '.').strip() for s in raw if s.strip()]
    return sentences if sentences else [cleaned]


def _strip_bibliography_section(text: str) -> str:
    """Exclude trailing References / Bibliography / Works Cited section from plagiarism matching."""
    match = re.search(
        r'\n\s*(?:references|bibliography|works\s+cited|literature\s+cited)\s*\n',
        text,
        re.IGNORECASE
    )
    if match and match.start() >= len(text) * 0.45:
        return text[:match.start()].strip()
    return text


def _split_paragraphs(text: str) -> list[str]:
    """Divide document into meaningful paragraphs or overlapping 3-sentence chunks."""
    normalized = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', text.strip())
    raw_paras = [re.sub(r'\s+', ' ', p).strip() for p in re.split(r'\n{2,}', normalized) if p.strip()]
    meaningful = [p for p in raw_paras if len(_tokenize(p, remove_stopwords=True)) >= 5]
    if len(meaningful) >= 2:
        return meaningful

    # Fallback: build overlapping 3-sentence chunks when PDF/text lacks blank-line paragraph breaks
    sentences = _split_sentences(normalized)
    if len(sentences) <= 3:
        return [s for s in [' '.join(sentences)] if len(_tokenize(s, remove_stopwords=True)) >= 4]

    chunks = []
    step = 2
    for i in range(0, len(sentences), step):
        chunk = ' '.join(sentences[i:i + 3]).strip()
        if len(_tokenize(chunk, remove_stopwords=True)) >= 5:
            chunks.append(chunk)
    return chunks


def _strip_jats_xml(raw_text: str) -> str:
    if not raw_text:
        return ''
    cleaned = re.sub(r'<[^>]+>', ' ', raw_text)
    cleaned = html.unescape(cleaned)
    return re.sub(r'\s+', ' ', cleaned).strip()


def _reconstruct_openalex_abstract(inverted_index: dict | None) -> str:
    if not inverted_index or not isinstance(inverted_index, dict):
        return ''
    positions: list[tuple[int, str]] = []
    for word, pos_list in inverted_index.items():
        if isinstance(pos_list, list):
            for pos in pos_list:
                positions.append((pos, word))
    if not positions:
        return ''
    positions.sort(key=lambda item: item[0])
    return ' '.join(word for _, word in positions)


def _get_config(key: str, default: str = '') -> str:
    try:
        if current_app:
            return str(current_app.config.get(key, os.getenv(key, default)) or default).strip()
    except RuntimeError:
        pass
    return str(os.getenv(key, default) or default).strip()


def _cache_get(cache_dict: dict, cache_key: str, ttl_seconds: int):
    now = time.time()
    with _CACHE_LOCK:
        entry = cache_dict.get(cache_key)
        if not entry:
            return None
        ts, val = entry
        if now - ts > ttl_seconds:
            del cache_dict[cache_key]
            return None
        return val


def _cache_set(cache_dict: dict, cache_key: str, value) -> None:
    now = time.time()
    with _CACHE_LOCK:
        if len(cache_dict) >= _MAX_CACHE_ENTRIES:
            oldest_key = min(cache_dict, key=lambda k: cache_dict[k][0])
            del cache_dict[oldest_key]
        cache_dict[cache_key] = (now, value)


def _http_get_bytes(url: str, headers: dict | None = None, timeout: int = 8, max_bytes: int = 2_500_000) -> tuple[bytes | None, str | None]:
    req_headers = {'User-Agent': 'PlagiCheckAcademic/2.0 (mailto:research@plagicheck.edu)'}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers, method='GET')
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read(max_bytes), None
    except urllib.error.HTTPError as e:
        if e.code == 429:
            return None, 'rate_limited'
        return None, f'http_{e.code}'
    except Exception as e:
        return None, str(e)


def _http_get_json(url: str, headers: dict | None = None, timeout: int = 8) -> tuple[dict | None, str | None]:
    raw, err = _http_get_bytes(url, headers=headers, timeout=timeout, max_bytes=1_500_000)
    if err or raw is None:
        return None, err
    try:
        return json.loads(raw.decode('utf-8')), None
    except Exception as e:
        return None, str(e)


def extract_document_signals(text: str) -> dict:
    """Extract DOIs, candidate title, and representative search queries from the document."""
    dois = []
    for match in DOI_REGEX.findall(text[:8000]):
        clean_doi = match.rstrip('.,;)]')
        if clean_doi not in dois:
            dois.append(clean_doi)
        if len(dois) >= 2:
            break

    lines = [re.sub(r'\s+', ' ', ln).strip() for ln in text.splitlines() if ln.strip()]
    candidate_title = ''
    for ln in lines[:10]:
        words = _tokenize(ln, remove_stopwords=False)
        if 4 <= len(words) <= 24 and not ln.lower().startswith(('http', 'doi:', 'abstract', 'volume', 'issn')):
            candidate_title = ' '.join(_tokenize(ln, remove_stopwords=True)[:10]) or ln[:120]
            break

    queries: list[str] = []
    if candidate_title:
        queries.append(candidate_title)

    # Global top keywords
    tokens = _tokenize(text, remove_stopwords=True)
    freq: dict[str, int] = {}
    for t in tokens:
        freq[t] = freq.get(t, 0) + 1
    top_terms = [w for w, _ in sorted(freq.items(), key=lambda kv: kv[1], reverse=True)[:8]]
    if top_terms:
        q_top = ' '.join(top_terms)
        if q_top not in queries:
            queries.append(q_top)

    # Distinctive body sentence
    sentences = _split_sentences(text)
    long_sents = sorted(sentences, key=lambda s: len(_tokenize(s, remove_stopwords=True)), reverse=True)
    for sent in long_sents[:2]:
        s_tokens = _tokenize(sent, remove_stopwords=True)[:8]
        if len(s_tokens) >= 4:
            q_sent = ' '.join(s_tokens)
            if q_sent not in queries:
                queries.append(q_sent)
                break

    return {'dois': dois, 'queries': queries[:3]}


def _lookup_doi_direct(doi: str, timeout: int, ttl: int) -> list[dict]:
    """Fetch exact paper record when a DOI is present in the uploaded document."""
    cache_key = f"doi:{doi.lower()}"
    cached = _cache_get(_QUERY_CACHE, cache_key, ttl)
    if cached:
        return cached.get('papers', [])

    papers = []
    oa_url = f"https://api.openalex.org/works/https://doi.org/{urllib.parse.quote(doi)}"
    data, err = _http_get_json(oa_url, timeout=timeout)
    if not err and data and data.get('title'):
        abstract = _reconstruct_openalex_abstract(data.get('abstract_inverted_index'))
        authors = [
            a.get('author', {}).get('display_name', '')
            for a in (data.get('authorships') or [])[:8]
            if a.get('author', {}).get('display_name')
        ]
        venue = ((data.get('primary_location') or {}).get('source') or {}).get('display_name') or 'OpenAlex DOI Record'
        oa_link = (data.get('open_access') or {}).get('oa_url')
        papers.append({
            'title': data['title'].strip(),
            'authors': authors or ['Unknown Author'],
            'publicationYear': data.get('publication_year'),
            'venue': venue,
            'doi': doi,
            'sourceUrl': oa_link or f"https://doi.org/{doi}",
            'oaPdfUrl': oa_link if (oa_link and ('pdf' in oa_link.lower() or 'arxiv.org' in oa_link.lower())) else None,
            'provider': 'OpenAlex',
            'abstract': abstract
        })

    _cache_set(_QUERY_CACHE, cache_key, {'papers': papers})
    return papers


def _query_openalex(query: str, timeout: int, ttl: int) -> dict:
    cache_key = f"openalex:{query}"
    cached = _cache_get(_QUERY_CACHE, cache_key, ttl)
    if cached:
        return cached

    mailto = _get_config('OPENALEX_MAILTO')
    params = {
        'search': query,
        'per-page': '6',
        'select': 'id,doi,title,publication_year,authorships,primary_location,open_access,abstract_inverted_index'
    }
    if mailto:
        params['mailto'] = mailto
    url = f"https://api.openalex.org/works?{urllib.parse.urlencode(params)}"
    data, err = _http_get_json(url, timeout=timeout)

    if err or not data:
        status = 'rate_limited' if err == 'rate_limited' else 'unavailable'
        msg = 'OpenAlex rate limit reached.' if status == 'rate_limited' else 'OpenAlex API could not be reached.'
        return {'provider': 'OpenAlex', 'status': status, 'message': msg, 'papers': []}

    papers = []
    for work in data.get('results', []):
        title = (work.get('title') or '').strip()
        abstract = _reconstruct_openalex_abstract(work.get('abstract_inverted_index'))
        if not title:
            continue
        authors = [
            a.get('author', {}).get('display_name', '')
            for a in (work.get('authorships') or [])[:8]
            if a.get('author', {}).get('display_name')
        ]
        raw_doi = (work.get('doi') or '').replace('https://doi.org/', '').strip()
        venue = ((work.get('primary_location') or {}).get('source') or {}).get('display_name') or 'OpenAlex Indexed Publication'
        oa_url = (work.get('open_access') or {}).get('oa_url')
        if not abstract and not oa_url:
            continue
        source_url = oa_url or (f"https://doi.org/{raw_doi}" if raw_doi else work.get('id', ''))
        papers.append({
            'title': title,
            'authors': authors or ['Unknown Author'],
            'publicationYear': work.get('publication_year'),
            'venue': venue,
            'doi': raw_doi or None,
            'sourceUrl': source_url,
            'oaPdfUrl': oa_url,
            'provider': 'OpenAlex',
            'abstract': abstract
        })

    result = {
        'provider': 'OpenAlex',
        'status': 'checked',
        'message': f'Checked {len(papers)} OpenAlex record(s).',
        'papers': papers
    }
    _cache_set(_QUERY_CACHE, cache_key, result)
    return result


def _query_crossref(query: str, timeout: int, ttl: int) -> dict:
    cache_key = f"crossref:{query}"
    cached = _cache_get(_QUERY_CACHE, cache_key, ttl)
    if cached:
        return cached

    mailto = _get_config('CROSSREF_MAILTO')
    params = {'query': query, 'rows': '6'}
    if mailto:
        params['mailto'] = mailto
    url = f"https://api.crossref.org/works?{urllib.parse.urlencode(params)}"
    data, err = _http_get_json(url, timeout=timeout)

    if err or not data:
        status = 'rate_limited' if err == 'rate_limited' else 'unavailable'
        msg = 'Crossref rate limit reached.' if status == 'rate_limited' else 'Crossref API could not be reached.'
        return {'provider': 'Crossref', 'status': status, 'message': msg, 'papers': []}

    papers = []
    for item in (data.get('message') or {}).get('items', []):
        title_list = item.get('title') or []
        title = title_list[0].strip() if title_list else ''
        abstract = _strip_jats_xml(item.get('abstract', ''))
        if not title or not abstract:
            continue
        authors = []
        for a in (item.get('author') or [])[:8]:
            full_name = f"{a.get('given', '')} {a.get('family', '')}".strip()
            if full_name:
                authors.append(full_name)
        pub_parts = (
            (item.get('published-print') or {}).get('date-parts')
            or (item.get('published-online') or {}).get('date-parts')
            or (item.get('created') or {}).get('date-parts')
            or [[]]
        )
        year = pub_parts[0][0] if pub_parts and pub_parts[0] else None
        container = item.get('container-title') or []
        venue = container[0].strip() if container else 'Crossref Peer-Reviewed Journal'
        doi = (item.get('DOI') or '').strip()
        source_url = item.get('URL') or (f"https://doi.org/{doi}" if doi else '')
        papers.append({
            'title': title,
            'authors': authors or ['Unknown Author'],
            'publicationYear': year,
            'venue': venue,
            'doi': doi or None,
            'sourceUrl': source_url,
            'provider': 'Crossref',
            'abstract': abstract
        })

    result = {
        'provider': 'Crossref',
        'status': 'checked',
        'message': f'Checked {len(papers)} Crossref record(s) with abstracts.',
        'papers': papers
    }
    _cache_set(_QUERY_CACHE, cache_key, result)
    return result


def _query_semantic_scholar(query: str, timeout: int, ttl: int) -> dict:
    cache_key = f"s2:{query}"
    cached = _cache_get(_QUERY_CACHE, cache_key, ttl)
    if cached:
        return cached

    api_key = _get_config('SEMANTIC_SCHOLAR_API_KEY')
    headers = {'x-api-key': api_key} if api_key else {}
    params = {
        'query': query,
        'limit': '6',
        'fields': 'title,authors,year,venue,externalIds,url,openAccessPdf,abstract'
    }
    url = f"https://api.semanticscholar.org/graph/v1/paper/search?{urllib.parse.urlencode(params)}"
    data, err = _http_get_json(url, headers=headers, timeout=timeout)

    if err or not data:
        status = 'rate_limited' if err == 'rate_limited' else 'unavailable'
        msg = (
            'Semantic Scholar public rate limit reached (set SEMANTIC_SCHOLAR_API_KEY in .env for dedicated quota).'
            if status == 'rate_limited'
            else 'Semantic Scholar API could not be reached.'
        )
        return {'provider': 'Semantic Scholar', 'status': status, 'message': msg, 'papers': []}

    papers = []
    for item in data.get('data', []):
        title = (item.get('title') or '').strip()
        abstract = (item.get('abstract') or '').strip()
        oa_pdf = (item.get('openAccessPdf') or {}).get('url')
        if not title or (not abstract and not oa_pdf):
            continue
        authors = [a.get('name', '').strip() for a in (item.get('authors') or [])[:8] if a.get('name')]
        ext_ids = item.get('externalIds') or {}
        doi = ext_ids.get('DOI')
        source_url = oa_pdf or item.get('url') or (f"https://doi.org/{doi}" if doi else '')
        papers.append({
            'title': title,
            'authors': authors or ['Unknown Author'],
            'publicationYear': item.get('year'),
            'venue': (item.get('venue') or '').strip() or 'Semantic Scholar Indexed Paper',
            'doi': doi or None,
            'sourceUrl': source_url,
            'oaPdfUrl': oa_pdf,
            'provider': 'Semantic Scholar',
            'abstract': abstract
        })

    result = {
        'provider': 'Semantic Scholar',
        'status': 'checked',
        'message': f'Checked {len(papers)} Semantic Scholar record(s).',
        'papers': papers
    }
    _cache_set(_QUERY_CACHE, cache_key, result)
    return result


def _query_europe_pmc(query: str, timeout: int, ttl: int) -> dict:
    cache_key = f"epmc:{query}"
    cached = _cache_get(_QUERY_CACHE, cache_key, ttl)
    if cached:
        return cached

    params = {'query': query, 'format': 'json', 'pageSize': '6', 'resultType': 'core'}
    url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/search?{urllib.parse.urlencode(params)}"
    data, err = _http_get_json(url, timeout=timeout)

    if err or not data:
        status = 'rate_limited' if err == 'rate_limited' else 'unavailable'
        msg = 'Europe PMC rate limit reached.' if status == 'rate_limited' else 'Europe PMC repository could not be reached.'
        return {'provider': 'Europe PMC', 'status': status, 'message': msg, 'papers': []}

    papers = []
    for item in (data.get('resultList') or {}).get('result', []):
        title = (item.get('title') or '').strip().rstrip('.')
        abstract = _strip_jats_xml(item.get('abstractText', ''))
        pmcid = (item.get('pmcid') or '').strip()
        if not title or (not abstract and not pmcid):
            continue
        author_str = item.get('authorString') or ''
        authors = [a.strip() for a in author_str.split(',') if a.strip()][:8]
        doi = (item.get('doi') or '').strip()
        pmid = (item.get('pmid') or '').strip()
        if pmcid:
            source_url = f"https://europepmc.org/article/PMC/{pmcid}"
        elif doi:
            source_url = f"https://doi.org/{doi}"
        elif pmid:
            source_url = f"https://europepmc.org/article/MED/{pmid}"
        else:
            source_url = 'https://europepmc.org/'
        papers.append({
            'title': title,
            'authors': authors or ['Unknown Author'],
            'publicationYear': int(item['pubYear']) if str(item.get('pubYear', '')).isdigit() else None,
            'venue': (item.get('journalTitle') or '').strip() or 'Europe PMC Open Access',
            'doi': doi or None,
            'pmcid': pmcid or None,
            'sourceUrl': source_url,
            'provider': 'Europe PMC',
            'abstract': abstract
        })

    result = {
        'provider': 'Europe PMC',
        'status': 'checked',
        'message': f'Checked {len(papers)} Europe PMC open-access record(s).',
        'papers': papers
    }
    _cache_set(_QUERY_CACHE, cache_key, result)
    return result


def _query_arxiv(query: str, timeout: int, ttl: int) -> dict:
    cache_key = f"arxiv:{query}"
    cached = _cache_get(_QUERY_CACHE, cache_key, ttl)
    if cached:
        return cached

    params = {'search_query': f'all:{query}', 'start': '0', 'max_results': '5'}
    url = f"https://export.arxiv.org/api/query?{urllib.parse.urlencode(params)}"
    raw, err = _http_get_bytes(url, timeout=timeout, max_bytes=500_000)
    if err or not raw:
        return {'provider': 'arXiv', 'status': 'unavailable', 'message': 'arXiv API could not be reached.', 'papers': []}

    papers = []
    try:
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        root = ET.fromstring(raw)
        for entry in root.findall('atom:entry', ns):
            title = re.sub(r'\s+', ' ', (entry.findtext('atom:title', '', ns) or '')).strip()
            abstract = re.sub(r'\s+', ' ', (entry.findtext('atom:summary', '', ns) or '')).strip()
            if not title or not abstract:
                continue
            authors = [
                (a.findtext('atom:name', '', ns) or '').strip()
                for a in entry.findall('atom:author', ns)[:8]
            ]
            authors = [a for a in authors if a]
            published = entry.findtext('atom:published', '', ns)
            year = int(published[:4]) if published[:4].isdigit() else None
            abs_id = (entry.findtext('atom:id', '', ns) or '').strip()
            pdf_url = abs_id.replace('/abs/', '/pdf/') + '.pdf' if '/abs/' in abs_id else None
            papers.append({
                'title': title,
                'authors': authors or ['Unknown Author'],
                'publicationYear': year,
                'venue': 'arXiv Open Access Preprint',
                'doi': None,
                'sourceUrl': abs_id or 'https://arxiv.org/',
                'oaPdfUrl': pdf_url,
                'provider': 'arXiv',
                'abstract': abstract
            })
    except Exception:
        return {'provider': 'arXiv', 'status': 'unavailable', 'message': 'arXiv XML parse failed.', 'papers': []}

    result = {
        'provider': 'arXiv',
        'status': 'checked',
        'message': f'Checked {len(papers)} arXiv open-access record(s).',
        'papers': papers
    }
    _cache_set(_QUERY_CACHE, cache_key, result)
    return result


def _fetch_open_access_full_text(paper: dict, timeout: int, ttl: int) -> str:
    """
    Legally retrieve full text for open-access papers via Europe PMC XML or OA PDF.
    Returns extracted full text or empty string if inaccessible.
    """
    pmcid = paper.get('pmcid')
    oa_pdf = paper.get('oaPdfUrl') or ''
    cache_key = f"ft:{pmcid or oa_pdf}"
    if not pmcid and not oa_pdf:
        return ''

    cached = _cache_get(_FULLTEXT_CACHE, cache_key, ttl)
    if cached is not None:
        return cached

    full_text = ''
    if pmcid:
        xml_url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/{urllib.parse.quote(pmcid)}/fullTextXML"
        raw, err = _http_get_bytes(xml_url, timeout=timeout, max_bytes=1_500_000)
        if not err and raw:
            stripped = _strip_jats_xml(raw.decode('utf-8', errors='replace'))
            if len(stripped) > 300:
                full_text = stripped[:150000]

    if not full_text and oa_pdf:
        pdf_url = oa_pdf.replace('http://', 'https://') if oa_pdf.startswith('http://arxiv.org') else oa_pdf
        if 'arxiv.org/abs/' in pdf_url:
            pdf_url = pdf_url.replace('/abs/', '/pdf/') + '.pdf'
        raw, err = _http_get_bytes(pdf_url, timeout=timeout, max_bytes=1_200_000)
        if not err and raw and raw[:4] == b'%PDF':
            try:
                import pypdf
                reader = pypdf.PdfReader(io.BytesIO(raw))
                pages = [(p.extract_text() or '') for p in reader.pages[:10]]
                joined = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', '\n\n'.join(pages))
                if len(joined.strip()) > 300:
                    full_text = joined.strip()[:100000]
            except Exception:
                pass

    _cache_set(_FULLTEXT_CACHE, cache_key, full_text)
    return full_text


def _compute_tfidf_and_semantic_matrices(
    uploaded_units: list[str],
    paper_units: list[str]
) -> tuple[list[list[float]], list[list[float]]]:
    """
    Compute word TF-IDF cosine matrix and semantic (character n-gram + LSA) cosine matrix
    between uploaded_units and paper_units.
    """
    if not uploaded_units or not paper_units:
        return [], []

    corpus = uploaded_units + paper_units
    n_up = len(uploaded_units)

    # 1. Word TF-IDF Cosine Matrix
    try:
        word_vec = TfidfVectorizer(ngram_range=(1, 2), stop_words='english', sublinear_tf=True)
        w_mat = word_vec.fit_transform(corpus)
        tfidf_sim = sklearn_cosine(w_mat[:n_up], w_mat[n_up:]).tolist()
    except Exception:
        tfidf_sim = [[0.0] * len(paper_units) for _ in uploaded_units]

    # 2. Semantic Similarity Matrix (Char-wb n-grams + TruncatedSVD LSA when enough units exist)
    try:
        char_vec = TfidfVectorizer(analyzer='char_wb', ngram_range=(3, 5), sublinear_tf=True, max_features=4000)
        c_mat = char_vec.fit_transform(corpus)
        if c_mat.shape[0] >= 24 and c_mat.shape[1] >= 12:
            n_comp = min(16, c_mat.shape[0] - 1, c_mat.shape[1] - 1)
            if n_comp >= 2:
                svd = TruncatedSVD(n_components=n_comp, random_state=42)
                lsa_mat = svd.fit_transform(c_mat)
                semantic_sim = sklearn_cosine(lsa_mat[:n_up], lsa_mat[n_up:]).tolist()
            else:
                semantic_sim = sklearn_cosine(c_mat[:n_up], c_mat[n_up:]).tolist()
        else:
            semantic_sim = sklearn_cosine(c_mat[:n_up], c_mat[n_up:]).tolist()
    except Exception:
        semantic_sim = [[0.0] * len(paper_units) for _ in uploaded_units]

    return tfidf_sim, semantic_sim


def _stem_token(w: str) -> str:
    """Lightweight suffix stripper to catch morphological paraphrases."""
    for suf in ('ization', 'ational', 'fulness', 'ousness', 'iveness', 'ement', 'ment', 'tion', 'sion', 'ance', 'ence', 'able', 'ible', 'ally', 'ers', 'ing', 'ies', 'ied', 'ed', 'er', 'ly', 'es', 's'):
        if len(w) > len(suf) + 3 and w.endswith(suf):
            return w[:-len(suf)]
    return w


def _is_excluded_academic_boilerplate(text: str) -> bool:
    """Skip properly quoted/cited passages, bibliography entries, and generic academic boilerplate."""
    s = text.strip()
    if not s:
        return True
    # Normalize smart quotes for reliable detection
    s_norm_quotes = s.replace('\u201c', '"').replace('\u201d', '"')
    quoted = re.findall(r'"([^"]{15,})"', s_norm_quotes)
    has_citation = bool(re.search(
        r'(?:\[[0-9,\s-]+\]|(?:[A-Z][A-Za-z\-]+(?:\s+et\s+al\.)?\s+)?\((?:[A-Z][A-Za-z\-]+(?:\s+et\s+al\.)?,?\s*)?(?:19|20)\d{2}[a-z]?(?:,\s*p+\.\s*\d+)?\))',
        s
    ))
    if quoted:
        quote_len = sum(len(q) for q in quoted)
        if quote_len >= 0.60 * len(s) or (has_citation and quote_len >= 0.35 * len(s)):
            return True
    # Bibliography / reference entry line (IEEE [1] Author..., APA Author, A. (2020)..., or vol/pp)
    if (
        re.match(r'^\[\d+\]\s+[A-Z]', s)
        or re.match(r'^[A-Z][a-zA-Z\-]+,\s+[A-Z]\..*\((?:19|20)\d{2}\)', s)
        or re.search(r'\bpp\.\s*\d+[-–]\d+|\bvol\.\s*\d+\b', s, re.IGNORECASE)
    ):
        return True
    # Generic structural academic framing & common methodology boilerplate
    if re.search(
        r'^(?:the remainder of this paper is organized|section \d+ concludes|acknowledg(?:e)?ments?|'
        r'references|bibliography|conflict(?:s)? of interest|data availability statement|'
        r'ethics approval|funding information)\b',
        s,
        re.IGNORECASE
    ):
        return True
    return False


def _score_pair(
    up_text: str,
    ref_text: str,
    tfidf_val: float,
    semantic_val: float
) -> tuple[float, str]:
    """
    Combine Exact, N-gram Jaccard, Stemmed Containment, TF-IDF Cosine, and Semantic LSA similarity.
    Returns (similarity_pct, match_type).
    """
    if _is_excluded_academic_boilerplate(up_text):
        return 0.0, 'ORIGINAL'

    up_norm = _normalize(up_text)
    ref_norm = _normalize(ref_text)
    up_content = _tokenize(up_text, remove_stopwords=True)
    ref_content = _tokenize(ref_text, remove_stopwords=True)
    if len(up_content) < 5 or len(ref_content) < 4:
        return 0.0, 'ORIGINAL'

    if len(up_norm) >= 25 and (up_norm in ref_norm or (len(ref_norm) >= 25 and ref_norm in up_norm)):
        return 96.0, 'VERBATIM'

    up_words = _tokenize(up_text, remove_stopwords=False)
    ref_words = _tokenize(ref_text, remove_stopwords=False)
    j2 = _jaccard(_ngrams(up_words, 2), _ngrams(ref_words, 2))
    j3 = _jaccard(_ngrams(up_words, 3), _ngrams(ref_words, 3))

    up_stems = {_stem_token(w) for w in up_content}
    ref_stems = {_stem_token(w) for w in ref_content}
    containment = len(set(up_content) & set(ref_content)) / len(set(up_content))
    stem_containment = len(up_stems & ref_stems) / len(up_stems)

    combined = (
        0.28 * max(0.0, tfidf_val)
        + 0.25 * max(0.0, semantic_val)
        + 0.27 * max(containment, stem_containment * 0.92)
        + 0.12 * j2
        + 0.08 * j3
    ) * 100.0

    if combined >= 68.0:
        return round(min(100.0, combined), 1), 'VERBATIM'
    if combined >= 32.0 or (max(tfidf_val, semantic_val) >= 0.45 and stem_containment >= 0.35):
        return round(max(combined, 36.0), 1), 'PARAPHRASE'
    return round(combined, 1), 'ORIGINAL'


def detect_research_paper_plagiarism(submitted_text: str) -> dict:
    """
    Compare uploaded document against OpenAlex, Crossref, Semantic Scholar, Europe PMC, and arXiv.
    Retrieves accessible open-access full text where available and runs multi-algorithm matching.
    """
    providers = ('OpenAlex', 'Crossref', 'Semantic Scholar', 'Europe PMC', 'arXiv')
    if _get_config('ENABLE_RESEARCH_PAPER_CHECK', 'true').lower() not in ('true', '1'):
        return {
            'researchPaperSimilarity': 0.0,
            'exactMatchPercentage': 0.0,
            'paraphrasedMatchPercentage': 0.0,
            'matchingSourcesCount': 0,
            'sourcesCheckedCount': 0,
            'fullTextPapersCount': 0,
            'verificationStatus': 'UNVERIFIED_SOURCE_UNAVAILABLE',
            'researchPaperMatches': [],
            'researchSourceStatuses': [
                {'provider': name, 'status': 'disabled', 'papersChecked': 0, 'message': 'Research paper checking is disabled in server configuration.'}
                for name in providers
            ],
            'papersCheckedCount': 0,
            'sentenceMatches': {}
        }

    timeout = min(int(_get_config('RESEARCH_API_TIMEOUT', '3') or '3'), 3)
    ttl = int(_get_config('RESEARCH_PAPER_CACHE_TTL', '900') or '900')
    signals = extract_document_signals(submitted_text)
    seen_q: set[str] = set()
    queries = []
    for q in signals['queries']:
        ql = q.strip().lower()
        if ql and ql not in seen_q:
            seen_q.add(ql)
            queries.append(q)
    dois = signals['dois']
    # Cap queries per provider to keep scans fast (1 when DOI is present, 2 otherwise)
    queries = queries[:1] if dois else queries[:2]

    provider_fns = [
        ('OpenAlex', _query_openalex),
        ('Crossref', _query_crossref),
        ('Semantic Scholar', _query_semantic_scholar),
        ('Europe PMC', _query_europe_pmc),
        ('arXiv', _query_arxiv),
    ]

    status_map: dict[str, dict] = {
        name: {'provider': name, 'status': 'unavailable', 'papersChecked': 0, 'message': 'Could not access source.'}
        for name, _ in provider_fns
    }
    raw_papers: list[dict] = []

    executor = ThreadPoolExecutor(max_workers=10)
    try:
        futures = {}
        for doi in dois:
            futures[executor.submit(_lookup_doi_direct, doi, timeout, ttl)] = ('DOI', 'OpenAlex')
        for name, fn in provider_fns:
            for q in queries:
                futures[executor.submit(fn, q, timeout, ttl)] = ('SEARCH', name)

        try:
            for future in as_completed(futures, timeout=timeout + 0.5):
                kind, name = futures[future]
                try:
                    res = future.result()
                    if kind == 'DOI':
                        if isinstance(res, list) and res:
                            raw_papers.extend(res)
                            status_map[name]['status'] = 'checked'
                            status_map[name]['papersChecked'] += len(res)
                    else:
                        papers = res.get('papers', [])
                        raw_papers.extend(papers)
                        prev = status_map[name]
                        if res.get('status') == 'checked':
                            prev['status'] = 'checked'
                            prev['papersChecked'] += len(papers)
                            prev['message'] = f"Checked {prev['papersChecked']} record(s) from {name}."
                        elif prev['status'] != 'checked':
                            prev['status'] = res.get('status', 'unavailable')
                            prev['message'] = res.get('message', f'{name} could not be accessed.')
                except Exception as e:
                    if status_map[name]['status'] != 'checked':
                        status_map[name]['status'] = 'error'
                        status_map[name]['message'] = f'{name} request failed: {e}'
        except TimeoutError:
            for fut, (_, name) in futures.items():
                if not fut.done():
                    fut.cancel()
                    if status_map[name]['status'] == 'unavailable':
                        status_map[name]['message'] = f'{name} timed out and was skipped.'
    finally:
        # Never block on slow/hung external HTTP sockets after timeout expires
        executor.shutdown(wait=False, cancel_futures=True)

    # Deduplicate papers by DOI or normalized title
    deduped: dict[str, dict] = {}
    for p in raw_papers:
        key = (p.get('doi') or '').lower().strip() or _normalize(p.get('title', ''))
        if not key:
            continue
        if key not in deduped:
            deduped[key] = p
        else:
            existing = deduped[key]
            if len(p.get('abstract', '')) > len(existing.get('abstract', '')):
                existing['abstract'] = p['abstract']
            if not existing.get('oaPdfUrl') and p.get('oaPdfUrl'):
                existing['oaPdfUrl'] = p['oaPdfUrl']
            if not existing.get('pmcid') and p.get('pmcid'):
                existing['pmcid'] = p['pmcid']

    papers_list = list(deduped.values())

    # Rank top candidates by title/abstract token overlap before fetching open-access full text
    doc_tokens = set(_tokenize(submitted_text, remove_stopwords=True))
    papers_list.sort(
        key=lambda p: len(doc_tokens & set(_tokenize(f"{p.get('title', '')} {p.get('abstract', '')}", remove_stopwords=True))),
        reverse=True
    )

    # Fetch open-access full text only for top 2 strong-overlap candidates with a tight 2s budget
    oa_candidates = [
        p for p in papers_list[:4]
        if (p.get('pmcid') or p.get('oaPdfUrl'))
        and len(doc_tokens & set(_tokenize(f"{p.get('title', '')} {p.get('abstract', '')}", remove_stopwords=True))) >= 3
    ][:2]
    full_text_count = 0
    if oa_candidates:
        ft_timeout = min(timeout, 2.0)
        ft_exec = ThreadPoolExecutor(max_workers=2)
        try:
            ft_futures = {ft_exec.submit(_fetch_open_access_full_text, p, ft_timeout, ttl): p for p in oa_candidates}
            try:
                for fut in as_completed(ft_futures, timeout=ft_timeout + 0.5):
                    p = ft_futures[fut]
                    try:
                        ft = fut.result()
                        if ft:
                            p['fullText'] = ft
                            p['comparisonScope'] = 'full_text'
                            full_text_count += 1
                        else:
                            p['comparisonScope'] = 'abstract_only'
                    except Exception:
                        p['comparisonScope'] = 'abstract_only'
            except TimeoutError:
                for fut, p in ft_futures.items():
                    if not fut.done():
                        fut.cancel()
                        # Negative-cache timed-out URLs so repeat scans don't stall again
                        _cache_set(_FULLTEXT_CACHE, f"ft:{p.get('pmcid') or p.get('oaPdfUrl')}", '')
                        p['comparisonScope'] = 'abstract_only'
        finally:
            ft_exec.shutdown(wait=False, cancel_futures=True)

    # Exclude trailing bibliography section from matching while preserving sentence indexing compatibility
    body_text = _strip_bibliography_section(submitted_text)
    sentences = _split_sentences(body_text)
    paragraphs = _split_paragraphs(body_text)
    total_words = max(1, len(_tokenize(body_text, remove_stopwords=False)))

    sentence_best_match: dict[int, dict] = {}
    paper_matches_acc: dict[str, dict] = {}

    # Relevance-first + deterministic tie-breaking across repeated scans
    papers_list.sort(key=lambda item: (
        -len(doc_tokens & set(_tokenize(f"{item.get('title', '')} {item.get('abstract', '')}", remove_stopwords=True))),
        (item.get('doi') or '').lower(),
        (item.get('title') or '').lower(),
        (item.get('provider') or '').lower()
    ))

    # Compare against top 8 most relevant deduplicated papers
    for p in papers_list[:8]:
        ref_body = p.get('fullText') or f"{p['title']}. {p.get('abstract', '')}"
        ref_tokens_set = set(_tokenize(ref_body, remove_stopwords=True))
        if len(doc_tokens & ref_tokens_set) < 2:
            continue
        ref_chunks = (_split_paragraphs(ref_body) or _split_sentences(ref_body))[:40]
        ref_sents = _split_sentences(ref_body)[:60]
        if not ref_chunks:
            continue

        # 1. Paragraph-level multi-algorithm comparison (TF-IDF + Semantic LSA + N-gram + Exact)
        p_tfidf, p_sem = _compute_tfidf_and_semantic_matrices(paragraphs, ref_chunks)
        para_matches = []
        matched_words_for_paper = 0

        for idx_u, up_para in enumerate(paragraphs):
            best_p_score = 0.0
            best_p_type = 'ORIGINAL'
            best_ref_para = ''
            for idx_r, ref_para in enumerate(ref_chunks):
                t_val = p_tfidf[idx_u][idx_r] if p_tfidf else 0.0
                s_val = p_sem[idx_u][idx_r] if p_sem else 0.0
                pct, m_type = _score_pair(up_para, ref_para, t_val, s_val)
                if m_type != 'ORIGINAL' and pct > best_p_score:
                    best_p_score = pct
                    best_p_type = m_type
                    best_ref_para = ref_para

            if best_ref_para:
                para_matches.append({
                    'paragraphIndex': idx_u,
                    'uploadedText': up_para,
                    'originalPassage': best_ref_para,
                    'similarityScore': best_p_score,
                    'matchType': best_p_type
                })
                matched_words_for_paper += len(_tokenize(up_para, remove_stopwords=False))

        had_para_match = bool(para_matches)

        # 2. Sentence-level attribution for document highlighting
        s_tfidf, s_sem = _compute_tfidf_and_semantic_matrices(sentences, ref_sents)
        for s_idx, up_sent in enumerate(sentences):
            best_s_score = 0.0
            best_s_type = 'ORIGINAL'
            best_ref_sent = ''
            for r_idx, ref_sent in enumerate(ref_sents):
                t_val = s_tfidf[s_idx][r_idx] if s_tfidf else 0.0
                s_val = s_sem[s_idx][r_idx] if s_sem else 0.0
                pct, m_type = _score_pair(up_sent, ref_sent, t_val, s_val)
                if m_type != 'ORIGINAL' and pct > best_s_score:
                    best_s_score = pct
                    best_s_type = m_type
                    best_ref_sent = ref_sent

            if best_ref_sent:
                prev = sentence_best_match.get(s_idx)
                if not prev or best_s_score > prev['similarityScore']:
                    sentence_best_match[s_idx] = {
                        'similarityScore': best_s_score,
                        'matchType': best_s_type,
                        'sourceName': f"{p['title']} ({p['provider']})",
                        'sourceUrl': p['sourceUrl'],
                        'matchedSourceExcerpt': best_ref_sent,
                        'isResearchPaper': True,
                        'doi': p.get('doi')
                    }
                if not had_para_match:
                    matched_words_for_paper += len(_tokenize(up_sent, remove_stopwords=False))
                    para_matches.append({
                        'paragraphIndex': s_idx,
                        'uploadedText': up_sent,
                        'originalPassage': best_ref_sent,
                        'similarityScore': best_s_score,
                        'matchType': best_s_type
                    })

        if para_matches:
            p_key = (p.get('doi') or '').lower().strip() or _normalize(p['title'])
            sim_pct = min(100.0, (matched_words_for_paper / total_words) * 100.0)
            paper_matches_acc[p_key] = {
                'title': p['title'],
                'authors': p['authors'],
                'publicationYear': p['publicationYear'],
                'venue': p['venue'],
                'doi': p['doi'],
                'sourceUrl': p['sourceUrl'],
                'provider': p['provider'],
                'comparisonScope': p.get('comparisonScope', 'abstract_only'),
                'similarityPercentage': round(sim_pct, 2),
                'matchedText': para_matches[0]['uploadedText'],
                'originalText': para_matches[0]['originalPassage'],
                'matchedPassages': para_matches
            }

    research_paper_matches = sorted(
        paper_matches_acc.values(),
        key=lambda x: x['similarityPercentage'],
        reverse=True
    )

    # Deduplicated sentence-level word totals (avoids counting same uploaded text twice)
    exact_words = 0
    paraphrase_words = 0
    for s_idx, m in sentence_best_match.items():
        w_len = len(_tokenize(sentences[s_idx], remove_stopwords=False))
        if m['matchType'] == 'VERBATIM':
            exact_words += w_len
        elif m['matchType'] == 'PARAPHRASE':
            paraphrase_words += w_len

    exact_pct = round(min(100.0, (exact_words / total_words) * 100.0), 2)
    paraphrase_pct = round(min(100.0, (paraphrase_words / total_words) * 100.0), 2)
    overall_research_sim = round(min(100.0, exact_pct + paraphrase_pct), 2)

    sources_checked_count = sum(1 for s in status_map.values() if s['status'] == 'checked')
    matching_sources_count = len(research_paper_matches)

    if overall_research_sim >= 15.0 or (matching_sources_count > 0 and exact_pct >= 5.0):
        verification_status = 'MATCH_FOUND'
    elif matching_sources_count > 0:
        verification_status = 'PARTIAL_MATCH'
    elif sources_checked_count == 0:
        verification_status = 'UNVERIFIED_SOURCE_UNAVAILABLE'
    else:
        verification_status = 'NO_MATCH_IN_CHECKED_SOURCES'

    return {
        'researchPaperSimilarity': overall_research_sim,
        'exactMatchPercentage': exact_pct,
        'paraphrasedMatchPercentage': paraphrase_pct,
        'matchingSourcesCount': matching_sources_count,
        'sourcesCheckedCount': sources_checked_count,
        'fullTextPapersCount': full_text_count,
        'verificationStatus': verification_status,
        'researchPaperMatches': research_paper_matches,
        'researchSourceStatuses': list(status_map.values()),
        'papersCheckedCount': len(papers_list),
        'sentenceMatches': sentence_best_match
    }
