"""
PlagiCheck Security Hardening - Server-Side Python NLP & AI Detection Engine
Performs robust, high-performance, resource-bounded academic text analysis:
- Normalized tokenization and n-gram shingling (1 to 4-grams)
- TF-IDF vectorization and Cosine Similarity matching
- Sentence-by-sentence attribution and match categorization
- Discourse template & AI burstiness analysis
"""

import math
import re
import time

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

AI_CLICHE_PHRASES = [
    r'in today\'?s fast-paced (?:digital )?world',
    r'plays a (?:pivotal|crucial|vital|fundamental) role',
    r'delving into (?:the)?',
    r'rich tapestry of',
    r'stands? as a testament to',
    r'navigating the complexities',
    r'foster a culture of',
    r'serves? as a cornerstone',
    r'myriad of (?:transformative )?possibilities',
    r'multifaceted approach',
    r'it is (?:important|crucial|essential) to note that',
    r'shed(?:s)? light on',
    r'furthermore,?\s+it is',
    r'in conclusion,?\s+it is evident',
    r'on the other hand,?\s+we must'
]

# Standard Curated Reference Corpus for Academic Alignment
REFERENCE_CORPUS = [
    {
        'name': 'Wikipedia: Climate change',
        'url': 'https://en.wikipedia.org/wiki/Climate_change',
        'text': "Climate change includes both global warming driven by human-induced emissions of greenhouse gases and the large-scale shifts in weather patterns. Though there have been previous periods of climatic change, since the mid-20th century humans have had an unprecedented impact on Earth's climate system and caused change on a global scale. The largest driver of warming is the emission of greenhouse gases, of which more than 90% are carbon dioxide and methane. Fossil fuel burning for energy consumption is the main source of these emissions, with additional contributions from agriculture, deforestation, and industrial processes."
    },
    {
        'name': 'Intergovernmental Panel on Climate Change (IPCC)',
        'url': 'https://www.ipcc.ch/reports/',
        'text': "The largest driver of warming is the emission of greenhouse gases, of which more than 90% are carbon dioxide and methane. Renewable alternatives like wind and solar power represent vital pathways to rapid decarbonization across electric grids. Human influence on the climate system is clear and evident from the increasing greenhouse gas concentrations."
    },
    {
        'name': 'Open Encyclopedia: Automobile & Transportation',
        'url': 'https://en.wikipedia.org/wiki/Car',
        'text': "Cars are one of the most important inventions in modern transportation. They are motor vehicles designed to carry people and goods from one place to another. Cars make travelling faster, easier, and more comfortable. They are widely used for personal transportation, business, tourism, and emergency services. A car consists of several important components, such as the engine, transmission, wheels, brakes, steering system, battery, and suspension."
    }
]


def normalize_text(text: str) -> str:
    """Normalize text by converting to lower case and removing excessive punctuation."""
    text = text.lower()
    text = re.sub(r'[^\w\s]', ' ', text)
    return re.sub(r'\s+', ' ', text).strip()


def tokenize(text: str, remove_stopwords: bool = False) -> list[str]:
    """Tokenize normalized string into words."""
    norm = normalize_text(text)
    if not norm:
        return []
    words = norm.split(' ')
    if remove_stopwords:
        return [w for w in words if len(w) > 1 and w not in STOP_WORDS]
    return words


def get_ngrams(tokens: list[str], n: int) -> set[tuple]:
    """Generate n-gram shingle tuples."""
    if len(tokens) < n:
        return set()
    return set(tuple(tokens[i:i + n]) for i in range(len(tokens) - n + 1))


def compute_cosine_similarity(tokens1: list[str], tokens2: list[str]) -> float:
    """Compute TF-IDF / term-frequency cosine similarity between token sets."""
    if not tokens1 or not tokens2:
        return 0.0

    tf1 = {}
    for t in tokens1:
        tf1[t] = tf1.get(t, 0) + 1

    tf2 = {}
    for t in tokens2:
        tf2[t] = tf2.get(t, 0) + 1

    all_terms = set(tf1.keys()).union(set(tf2.keys()))
    dot_product = sum(tf1.get(t, 0) * tf2.get(t, 0) for t in all_terms)

    mag1 = math.sqrt(sum(v * v for v in tf1.values()))
    mag2 = math.sqrt(sum(v * v for v in tf2.values()))

    if mag1 == 0 or mag2 == 0:
        return 0.0

    return dot_product / (mag1 * mag2)


def compute_jaccard_similarity(set1: set, set2: set) -> float:
    """Compute Jaccard overlap between shingle sets."""
    if not set1 or not set2:
        return 0.0
    intersection = len(set1.intersection(set2))
    union = len(set1.union(set2))
    return (intersection / union) if union > 0 else 0.0


def split_sentences(text: str) -> list[str]:
    """Split text into individual sentences reliably (abbreviation-aware)."""
    from backend.services.research_paper_service import _split_sentences
    sentences = _split_sentences(text)
    return sentences if sentences else ([text.strip()] if text.strip() else [])


_WEB_CACHE: dict[str, tuple[float, list[dict]]] = {}


def _fetch_wikipedia_web_sources(submitted_text: str, timeout: int = 2) -> list[dict]:
    """Query Wikipedia search + summary/extract API for distinctive sentences (cached & bounded)."""
    import json
    import urllib.parse
    import urllib.request
    from flask import has_app_context, current_app

    if has_app_context() and current_app.config.get('TESTING', False):
        return []

    sentences = [s for s in split_sentences(submitted_text) if len(tokenize(s, remove_stopwords=True)) >= 7]
    if not sentences:
        return []

    # Pick up to 2 longest distinctive sentences deterministically
    queries = sorted(sentences, key=lambda s: (-len(s), s))[:2]
    results: dict[str, dict] = {}
    now = time.time()

    for q in queries:
        q_words = ' '.join(tokenize(q, remove_stopwords=True)[:10])
        if not q_words:
            continue
        cached = _WEB_CACHE.get(q_words)
        if cached and (now - cached[0]) < 900:
            for item in cached[1]:
                results[item['url']] = item
            continue

        fetched: list[dict] = []
        try:
            search_url = (
                "https://en.wikipedia.org/w/api.php?"
                + urllib.parse.urlencode({
                    'action': 'query',
                    'list': 'search',
                    'srsearch': q_words,
                    'srlimit': 2,
                    'format': 'json',
                    'utf8': 1,
                })
            )
            req = urllib.request.Request(search_url, headers={'User-Agent': 'PlagiCheck/2.0 (academic-integrity)'})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode('utf-8', errors='ignore'))
            titles = [hit['title'] for hit in data.get('query', {}).get('search', []) if hit.get('title')][:2]
            if titles:
                ext_url = (
                    "https://en.wikipedia.org/w/api.php?"
                    + urllib.parse.urlencode({
                        'action': 'query',
                        'prop': 'extracts',
                        'explaintext': 1,
                        'exintro': 0,
                        'exchars': 6000,
                        'titles': '|'.join(titles),
                        'format': 'json',
                        'utf8': 1,
                    })
                )
                req2 = urllib.request.Request(ext_url, headers={'User-Agent': 'PlagiCheck/2.0 (academic-integrity)'})
                with urllib.request.urlopen(req2, timeout=timeout) as resp2:
                    ext_data = json.loads(resp2.read().decode('utf-8', errors='ignore'))
                for page in ext_data.get('query', {}).get('pages', {}).values():
                    title = page.get('title')
                    extract = (page.get('extract') or '').strip()
                    if title and len(extract) >= 80:
                        url = f"https://en.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
                        entry = {'name': f"Wikipedia: {title}", 'url': url, 'text': extract, 'category': 'web'}
                        fetched.append(entry)
                        results[url] = entry
        except Exception:
            pass
        _WEB_CACHE[q_words] = (now, fetched)

    return sorted(results.values(), key=lambda x: x['url'])


AI_FORMAL_TRANSITIONS = [
    r'\bmoreover\b',
    r'\bfurthermore\b',
    r'\badditionally\b',
    r'\bconsequently\b',
    r'\bnevertheless\b',
    r'\bnonetheless\b',
    r'\bnotably\b',
    r'\bcrucially\b',
    r'\bsignificantly\b',
    r'\bultimately\b',
    r'\bin summary\b',
    r'\bin conclusion\b',
    r'\boverall,?\b',
    r'\bthis underscores\b',
    r'\bit is worth noting\b',
    r'\bwide range of\b',
    r'\ba variety of\b',
    r'\bplays a (?:pivotal|crucial|vital|fundamental|key|significant) role\b',
    r'\bserves? as a\b',
    r'\bessential for\b',
    r'\bhas emerged as\b',
    r'\bin recent years\b',
    r'\bcannot be overstated\b'
]

HEDGING_PASSIVE_RE = re.compile(
    r'\b(?:is|are|was|were|be|been)\s+\w+(?:ed|en)\b|\b(?:widely|increasingly|typically|generally|often|commonly)\b',
    re.IGNORECASE
)

HUMAN_VOICE_RE = re.compile(
    r"(?:\b(?:i|we|my|our|us)\b|\b\w+n't\b|\b\w+'(?:re|ve|ll|d|m)\b|\b(?:frankly|honestly|actually|pretty|tricky|basically|weird|stuff|things|kind of|sort of)\b|[!?]|\([^)]{3,40}\))",
    re.IGNORECASE
)

def _compute_doc_ai_stats(full_text: str, sentences: list[str]) -> dict:
    """Compute document-level linguistic features for AI authorship estimation."""
    tokens = tokenize(full_text, remove_stopwords=False)
    word_count = len(tokens)
    lengths = [len(tokenize(s, remove_stopwords=False)) for s in sentences if s.strip()]
    mean_len = sum(lengths) / len(lengths) if lengths else 0.0
    variance = sum((l - mean_len) ** 2 for l in lengths) / len(lengths) if lengths else 0.0
    std_dev = math.sqrt(variance)
    burstiness_cv = (std_dev / mean_len) if mean_len > 0 else 0.0

    # Guiraud's Root TTR normalizes vocabulary richness across document lengths
    unique_tokens = len(set(tokens))
    root_ttr = unique_tokens / math.sqrt(max(1, word_count))

    # Repeated 3-gram phrasing ratio
    trigrams = [tuple(tokens[i:i + 3]) for i in range(max(0, len(tokens) - 2))]
    repeated_trigram_ratio = (
        (len(trigrams) - len(set(trigrams))) / max(1, len(trigrams))
        if trigrams else 0.0
    )

    # Repeated sentence starter uniformity
    starters = [tokenize(s, remove_stopwords=False)[0] for s in sentences if tokenize(s, remove_stopwords=False)]
    starter_uniformity = (
        1.0 - (len(set(starters)) / max(1, len(starters)))
        if len(starters) >= 3 else 0.0
    )

    lowered = full_text.lower()
    cliche_count = sum(len(re.findall(p, lowered)) for p in AI_CLICHE_PHRASES)
    transition_count = sum(len(re.findall(p, lowered)) for p in AI_FORMAL_TRANSITIONS)
    hedging_count = len(HEDGING_PASSIVE_RE.findall(full_text))
    human_voice_count = len(HUMAN_VOICE_RE.findall(full_text))

    is_inconclusive = word_count < 50 or len(sentences) < 3

    return {
        'wordCount': word_count,
        'sentenceCount': len(sentences),
        'meanLen': mean_len,
        'stdDev': std_dev,
        'burstinessCV': burstiness_cv,
        'rootTTR': root_ttr,
        'repeatedTrigramRatio': repeated_trigram_ratio,
        'starterUniformity': starter_uniformity,
        'clicheCount': cliche_count,
        'transitionCount': transition_count,
        'hedgingCount': hedging_count,
        'humanVoiceCount': human_voice_count,
        'isInconclusive': is_inconclusive
    }


def analyze_sentence_ai(sentence: str, doc_stats: dict) -> tuple[bool, float, list[str]]:
    """
    Score an individual sentence (0-100% AI likelihood) using multiple linguistic signals
    and return human-readable reasons for any elevated score.
    """
    if doc_stats.get('isInconclusive'):
        return False, 0.0, ['Insufficient document length for reliable sentence-level AI attribution']

    s_lower = sentence.lower()
    s_tokens = tokenize(sentence, remove_stopwords=False)
    s_len = len(s_tokens)
    reasons: list[str] = []
    score = 18.0  # neutral baseline

    # 1. Explicit LLM boilerplate cliches
    cliche_hits = sum(1 for p in AI_CLICHE_PHRASES if re.search(p, s_lower))
    if cliche_hits > 0:
        score += min(45.0, cliche_hits * 28.0)
        reasons.append('Contains formulaic LLM discourse phrasing')

    # 2. Formal transition adverbials / academic AI connectors
    trans_hits = sum(1 for p in AI_FORMAL_TRANSITIONS if re.search(p, s_lower))
    if trans_hits > 0:
        score += min(28.0, trans_hits * 14.0)
        reasons.append('Uses structured AI-typical transition markers')

    # 3. Hedging / passive-voice density
    hedge_hits = len(HEDGING_PASSIVE_RE.findall(sentence))
    if hedge_hits >= 1:
        score += min(16.0, hedge_hits * 8.0)
        reasons.append('Exhibits passive/hedging syntactic construction')

    # 4. Sentence length uniformity relative to document mean & low burstiness
    mean_len = doc_stats['meanLen']
    cv = doc_stats['burstinessCV']
    if cv < 0.30 and s_len >= 10 and abs(s_len - mean_len) <= 4.5:
        score += 18.0
        reasons.append('Uniform sentence length matching low document burstiness')

    # 5. Balanced multi-clause symmetry (commas + formal length without human voice)
    comma_count = sentence.count(',')
    human_hits = len(HUMAN_VOICE_RE.findall(sentence))
    if comma_count >= 2 and s_len >= 16 and human_hits == 0:
        score += 10.0
        reasons.append('Symmetrical multi-clause cadence with impersonal tone')

    # 6. Human voice / informal / first-person / contraction counter-signal
    if human_hits > 0:
        score -= min(28.0, human_hits * 11.0)

    # 7. Very short punchy sentence (< 8 words) reduces AI predictability
    if s_len < 8:
        score -= 10.0

    bounded = round(min(96.0, max(4.0, score)), 1)
    is_ai = bounded >= 48.0
    if is_ai and not reasons:
        reasons.append('Elevated predictability and uniform syntactic rhythm')
    return is_ai, bounded, reasons


def detect_ai_patterns(sentence: str, full_text: str) -> tuple[bool, float]:
    """Backwards-compatible sentence-level AI detector wrapper."""
    sentences = split_sentences(full_text)
    stats = _compute_doc_ai_stats(full_text, sentences)
    is_ai, score, _ = analyze_sentence_ai(sentence, stats)
    return is_ai, score


def _best_corpus_match(sentence: str, corpus_docs: list[dict]) -> tuple[float, dict | None, str]:
    """Compare a single sentence against a list of {'name', 'url', 'text'} documents."""
    from backend.services.research_paper_service import _is_excluded_academic_boilerplate, _stem_token

    if _is_excluded_academic_boilerplate(sentence):
        return 0.0, None, ""

    sent_tokens = tokenize(sentence, remove_stopwords=True)
    sent_words = tokenize(sentence, remove_stopwords=False)
    if len(sent_tokens) < 5:
        return 0.0, None, ""
    sent_token_set = set(sent_tokens)
    sent_stems_list = [_stem_token(w) for w in sent_tokens]
    sent_stems = set(sent_stems_list)
    sent_norm = normalize_text(sentence)
    sent_ngrams_3 = None
    sent_ngrams_2 = None
    sent_char4 = None
    min_shared_stems = max(2, int(len(sent_stems) * 0.22))

    best_score = 0.0
    best_source = None
    best_excerpt = ""

    for ref in corpus_docs:
        ref_text = ref.get('text') or ''
        if not ref_text:
            continue
        ref_norm = ref.get('_norm')
        if ref_norm is None:
            ref_norm = normalize_text(ref_text)
            ref['_norm'] = ref_norm

        # O(1)-style C substring search with word-boundary check (replaces slow regex scan)
        if len(sent_norm) >= 25:
            hit = ref_norm.find(sent_norm)
            if hit != -1:
                end = hit + len(sent_norm)
                if (hit == 0 or ref_norm[hit - 1] == ' ') and (end == len(ref_norm) or ref_norm[end] == ' '):
                    return 95.0, ref, ref_text[:200] + ("..." if len(ref_text) > 200 else "")

        prepped_sents = ref.get('_prepped_sents')
        if prepped_sents is None:
            prepped_sents = []
            doc_stems: set[str] = set()
            raw_ref_sents = split_sentences(ref_text)[:200]
            candidate_units = list(raw_ref_sents) + [
                f"{raw_ref_sents[i]} {raw_ref_sents[i + 1]}"
                for i in range(len(raw_ref_sents) - 1)
            ]
            for ref_sent in candidate_units:
                ref_tokens = tokenize(ref_sent, remove_stopwords=True)
                if len(ref_tokens) < 4:
                    continue
                ref_stems_list = [_stem_token(w) for w in ref_tokens]
                ref_stem_set = set(ref_stems_list)
                doc_stems.update(ref_stem_set)
                prepped_sents.append((
                    ref_sent,
                    ref_tokens,
                    set(ref_tokens),
                    ref_stems_list,
                    ref_stem_set,
                ))
            ref['_prepped_sents'] = prepped_sents
            ref['_doc_stems'] = doc_stems

        # Skip entire document if too few content stems overlap
        if len(sent_stems & ref['_doc_stems']) < min_shared_stems:
            continue

        for ref_sent, ref_tokens, ref_token_set, ref_stems_list, ref_stem_set in prepped_sents:
            # Fast mathematical lower-bound filter: below 22% stem overlap cannot hit paraphrase threshold
            shared_stems = len(sent_stems & ref_stem_set)
            if shared_stems < min_shared_stems:
                continue
            stem_containment = shared_stems / len(sent_stems)
            containment = len(sent_token_set & ref_token_set) / len(sent_token_set)
            if max(containment, stem_containment * 0.92) < 0.25:
                continue

            cos_sim = max(
                compute_cosine_similarity(sent_tokens, ref_tokens),
                compute_cosine_similarity(sent_stems_list, ref_stems_list) * 0.95
            )
            if sent_ngrams_2 is None:
                sent_ngrams_2 = get_ngrams(sent_words, 2)
                sent_ngrams_3 = get_ngrams(sent_words, 3)
                sent_char4 = {sent_norm[i:i + 4] for i in range(max(0, len(sent_norm) - 3))} if len(sent_norm) >= 4 else set()
            ref_words_all = tokenize(ref_sent, remove_stopwords=False)
            ref_s_norm = normalize_text(ref_sent)
            ref_char4 = {ref_s_norm[i:i + 4] for i in range(max(0, len(ref_s_norm) - 3))} if len(ref_s_norm) >= 4 else set()
            j2 = compute_jaccard_similarity(sent_ngrams_2, get_ngrams(ref_words_all, 2))
            j3 = compute_jaccard_similarity(sent_ngrams_3, get_ngrams(ref_words_all, 3))
            c4 = compute_jaccard_similarity(sent_char4, ref_char4)
            sim_pct = (
                cos_sim * 0.30
                + max(containment, stem_containment * 0.92) * 0.32
                + c4 * 0.16
                + j2 * 0.12
                + j3 * 0.10
            ) * 100.0
            if sim_pct > best_score:
                best_score = sim_pct
                best_source = ref
                best_excerpt = ref_sent[:220] + ("..." if len(ref_sent) > 220 else "")

    return round(best_score, 1), best_source, best_excerpt


def analyze_document_plagiarism(
    submitted_text: str,
    existing_docs: list[dict] | None = None,
    include_research_papers: bool = True,
    indexed_papers: list[dict] | None = None
) -> dict:
    """
    Unified 4-channel academic plagiarism and AI analysis pipeline:
    1. Web-based plagiarism detection
    2. Research paper-based plagiarism detection (OpenAlex, Crossref, Semantic Scholar, Europe PMC + Indexed Library)
    3. Existing document/database-based plagiarism detection
    4. AI-generated content detection
    """
    from backend.services.ai_detector import analyze_document_ai
    from backend.services.research_paper_service import detect_research_paper_plagiarism, _strip_bibliography_section
    from backend.services.citation_checker import check_citations_and_references

    start_time = time.time()
    body_text = _strip_bibliography_section(submitted_text)
    body_cutoff = len(body_text)
    sentences = split_sentences(submitted_text)
    all_tokens = tokenize(submitted_text, remove_stopwords=False)

    word_count = len(all_tokens)
    char_count = len(submitted_text)
    sentence_count = len(sentences)

    # Run Channel 2 (academic paper APIs) and live Wikipedia lookup in parallel
    from concurrent.futures import ThreadPoolExecutor
    if include_research_papers:
        _exec = ThreadPoolExecutor(max_workers=2)
        try:
            _f_res = _exec.submit(detect_research_paper_plagiarism, submitted_text)
            _f_wiki = _exec.submit(_fetch_wikipedia_web_sources, body_text)
            research_result = _f_res.result()
            live_web = _f_wiki.result()
        finally:
            _exec.shutdown(wait=False, cancel_futures=True)
    else:
        research_result = {
            'researchPaperSimilarity': 0.0,
            'researchPaperMatches': [],
            'researchSourceStatuses': [],
            'papersCheckedCount': 0,
            'sentenceMatches': {}
        }
        live_web = []
    research_sent_matches = research_result.get('sentenceMatches', {})

    db_corpus = [
        {
            'name': f"Internal Repository: {d['title']}",
            'url': f"plagicheck://analysis/{d['id']}",
            'text': d['text'],
            'category': 'database'
        }
        for d in (existing_docs or [])
        if d.get('text') and normalize_text(d['text']) != normalize_text(submitted_text)
    ]

    library_corpus = [
        {
            'name': f"Research Library: {p['title']} ({p.get('authors', 'Unknown')})",
            'url': f"plagicheck://library/{p['id']}",
            'text': p['extractedText'],
            'category': 'research_library',
            'paperId': p['id'],
            'authors': p.get('authors', 'Unknown'),
            'year': p.get('publicationYear'),
            'doi': p.get('doi')
        }
        for p in (indexed_papers or [])
        if p.get('extractedText') and normalize_text(p['extractedText']) != normalize_text(submitted_text)
    ]

    web_corpus = [{**r, 'category': 'web'} for r in REFERENCE_CORPUS] + live_web

    matches = []
    source_stats = {}
    matched_sentence_count = 0
    exact_matched_words = 0
    paraphrased_matched_words = 0
    web_matched_words = 0
    db_matched_words = 0
    lib_matched_words = 0
    lib_paper_matches: dict[str, dict] = {}

    ai_doc_result = analyze_document_ai(submitted_text, sentences)
    doc_ai_stats = ai_doc_result['docStats']
    sent_ai_results = ai_doc_result['sentenceResults']

    curr_idx = 0
    for idx, sentence in enumerate(sentences):
        start_char = submitted_text.find(sentence, curr_idx)
        if start_char == -1:
            start_char = curr_idx
        end_char = start_char + len(sentence)
        curr_idx = end_char

        sent_word_len = max(1, len(tokenize(sentence, remove_stopwords=False)))
        in_bibliography = start_char >= body_cutoff
        if in_bibliography:
            web_score, web_src, web_excerpt = 0.0, None, ''
            db_score, db_src, db_excerpt = 0.0, None, ''
            lib_score, lib_src, lib_excerpt = 0.0, None, ''
            res_match, res_score = None, 0.0
        else:
            web_score, web_src, web_excerpt = _best_corpus_match(sentence, web_corpus)
            db_score, db_src, db_excerpt = _best_corpus_match(sentence, db_corpus)
            lib_score, lib_src, lib_excerpt = _best_corpus_match(sentence, library_corpus)
            res_match = research_sent_matches.get(idx)
            res_score = res_match['similarityScore'] if res_match else 0.0

        if web_score >= 32.0:
            web_matched_words += sent_word_len
        if db_score >= 32.0:
            db_matched_words += sent_word_len
        if lib_score >= 32.0:
            lib_matched_words += sent_word_len

        # Pick strongest attribution among the plagiarism channels
        best_score = max(web_score, db_score, lib_score, res_score)
        best_category = None
        best_source_name = None
        best_source_url = None
        best_matched_excerpt = None
        is_research_paper = False

        if best_score >= 32.0:
            if res_score >= web_score and res_score >= db_score and res_score >= lib_score and res_match:
                best_category = 'research_paper'
                best_source_name = res_match['sourceName']
                best_source_url = res_match['sourceUrl']
                best_matched_excerpt = res_match['matchedSourceExcerpt']
                is_research_paper = True
            elif lib_score >= web_score and lib_score >= db_score and lib_src:
                best_category = 'research_library'
                best_source_name = lib_src['name']
                best_source_url = lib_src['url']
                best_matched_excerpt = lib_excerpt
                is_research_paper = True
                lib_url = lib_src['url']
                if lib_url not in lib_paper_matches:
                    lib_paper_matches[lib_url] = {
                        'title': lib_src['name'].replace('Research Library: ', ''),
                        'authors': [lib_src.get('authors', 'Unknown')],
                        'publicationYear': lib_src.get('year'),
                        'doi': lib_src.get('doi'),
                        'sourceUrl': lib_url,
                        'provider': 'Indexed Research Library',
                        'comparisonScope': 'full_text',
                        'similarityPercentage': 0.0,
                        'matchedText': sentence,
                        'originalText': lib_excerpt,
                        'matchedPassages': []
                    }
                lib_paper_matches[lib_url]['matchedPassages'].append({
                    'sentenceIndex': idx,
                    'uploadedText': sentence,
                    'originalPassage': lib_excerpt,
                    'similarityScore': lib_score,
                    'matchType': 'VERBATIM' if lib_score >= 68.0 else 'PARAPHRASE'
                })
            elif db_score >= web_score and db_src:
                best_category = 'database'
                best_source_name = db_src['name']
                best_source_url = db_src['url']
                best_matched_excerpt = db_excerpt
            elif web_src:
                best_category = 'web'
                best_source_name = web_src['name']
                best_source_url = web_src['url']
                best_matched_excerpt = web_excerpt

        is_ai, ai_score, ai_reasons = sent_ai_results[idx] if idx < len(sent_ai_results) else (False, 0.0, [])

        match_type = 'ORIGINAL'
        if best_score >= 68.0:
            match_type = 'VERBATIM'
            matched_sentence_count += 1
            exact_matched_words += sent_word_len
        elif best_score >= 32.0:
            match_type = 'PARAPHRASE'
            matched_sentence_count += 1
            paraphrased_matched_words += sent_word_len

        match_span = {
            'id': f"span-{idx}",
            'sentenceIndex': idx,
            'text': sentence,
            'startIndex': start_char,
            'endIndex': end_char,
            'similarityScore': round(best_score, 1),
            'matchType': match_type,
            'isAiPattern': is_ai,
            'aiScore': ai_score,
            'aiReasons': ai_reasons,
            'sourceCategory': best_category,
            'isResearchPaper': is_research_paper,
            'sourceName': best_source_name,
            'sourceUrl': best_source_url,
            'matchedSourceExcerpt': best_matched_excerpt
        }
        matches.append(match_span)

        if best_source_url and best_score >= 32.0:
            if best_source_url not in source_stats:
                source_stats[best_source_url] = {
                    'sourceName': best_source_name,
                    'sourceUrl': best_source_url,
                    'matchedText': best_matched_excerpt or '',
                    'scores': [],
                    'matchedPhrasesCount': 0,
                    'sourceCategory': best_category,
                    'searchEngine': (
                        'Research Paper API' if best_category == 'research_paper'
                        else 'Internal Database' if best_category == 'database'
                        else 'Web Reference Corpus'
                    )
                }
            source_stats[best_source_url]['scores'].append(best_score)
            source_stats[best_source_url]['matchedPhrasesCount'] += 1

    # Calculate overall plagiarism metrics (word-weighted & deduplicated, independent of AI score)
    total_words_safe = max(1, word_count)
    exact_match_pct = round(min(100.0, (exact_matched_words / total_words_safe) * 100.0), 2)
    paraphrased_match_pct = round(min(100.0, (paraphrased_matched_words / total_words_safe) * 100.0), 2)
    overall_similarity = round(min(100.0, exact_match_pct + paraphrased_match_pct), 2)

    # AI vs Human Likelihood from validated ML + stylometric analyzer (independent of plagiarism)
    ai_status = ai_doc_result['aiStatus']
    overall_ai = ai_doc_result['aiProbabilityPercentage']
    human_pct = ai_doc_result['humanPercentage']
    ai_verdict = ai_doc_result['aiVerdict']

    web_similarity = round(min(100.0, (web_matched_words / total_words_safe) * 100.0), 2)
    database_similarity = round(min(100.0, (db_matched_words / total_words_safe) * 100.0), 2)
    library_similarity = round(min(100.0, (lib_matched_words / total_words_safe) * 100.0), 2)
    ext_research_sim = round(research_result.get('researchPaperSimilarity', 0.0), 2)
    research_similarity = round(max(ext_research_sim, library_similarity), 2)

    combined_research_matches = list(research_result.get('researchPaperMatches', []))
    for lp in lib_paper_matches.values():
        matched_w = sum(len(tokenize(p['uploadedText'], remove_stopwords=False)) for p in lp['matchedPassages'])
        lp['similarityPercentage'] = round(min(100.0, (matched_w / total_words_safe) * 100.0), 2)
        combined_research_matches.append(lp)

    sources_checked_count = research_result.get('sourcesCheckedCount', 0) + (1 if library_corpus else 0)
    matching_sources_count = len(combined_research_matches) + sum(
        1 for s in source_stats.values() if s.get('sourceCategory') not in ('research_paper', 'research_library')
    )

    if overall_similarity >= 15.0 or (matching_sources_count > 0 and exact_match_pct >= 5.0):
        verification_status = 'MATCH_FOUND'
    elif matching_sources_count > 0:
        verification_status = 'PARTIAL_MATCH'
    elif include_research_papers and sources_checked_count == 0:
        verification_status = 'UNVERIFIED_SOURCE_UNAVAILABLE'
    else:
        verification_status = 'NO_MATCH_IN_CHECKED_SOURCES'

    originality = max(0.0, 100.0 - overall_similarity)

    if overall_similarity >= 50.0:
        risk_level = 'HIGH'
    elif overall_similarity >= 20.0:
        risk_level = 'MODERATE'
    else:
        risk_level = 'LOW'

    sources = []
    for s_data in source_stats.values():
        avg_pct = sum(s_data['scores']) / len(s_data['scores'])
        sources.append({
            'sourceName': s_data['sourceName'],
            'sourceUrl': s_data['sourceUrl'],
            'matchedText': s_data['matchedText'],
            'matchPercentage': round(avg_pct, 2),
            'matchedPhrasesCount': s_data['matchedPhrasesCount'],
            'sourceCategory': s_data['sourceCategory'],
            'searchEngine': s_data['searchEngine']
        })

    sources.sort(key=lambda s: s['matchPercentage'], reverse=True)
    elapsed_ms = int((time.time() - start_time) * 1000)

    corpus_lookup = {}
    for item in (web_corpus + db_corpus + library_corpus):
        corpus_lookup[item['url']] = item['text']

    ai_analysis = analyze_ai_writing_detailed(
        submitted_text, matches, overall_ai, human_pct, ai_verdict, ai_status, doc_ai_stats
    )
    citation_analysis = check_citations_and_references(submitted_text)
    heatmap_data = build_heatmap_data(submitted_text, matches)
    source_comparisons = build_side_by_side_comparisons(matches, sources, corpus_lookup)

    return {
        'wordCount': word_count,
        'characterCount': char_count,
        'sentenceCount': sentence_count,
        'similarityPercentage': round(overall_similarity, 2),
        'exactMatchPercentage': exact_match_pct,
        'paraphrasedMatchPercentage': paraphrased_match_pct,
        'researchPaperSimilarity': research_similarity,
        'webSimilarity': web_similarity,
        'databaseSimilarity': database_similarity,
        'matchingSourcesCount': matching_sources_count,
        'sourcesCheckedCount': sources_checked_count,
        'fullTextPapersCount': research_result.get('fullTextPapersCount', 0),
        'verificationStatus': verification_status,
        'originalityPercentage': round(originality, 2),
        'aiProbabilityPercentage': round(overall_ai, 2),
        'humanPercentage': round(human_pct, 2),
        'aiVerdict': ai_verdict,
        'riskLevel': risk_level,
        'processingTimeMs': elapsed_ms,
        'sources': sources,
        'matches': matches,
        'researchPaperMatches': combined_research_matches,
        'researchSourceStatuses': research_result.get('researchSourceStatuses', []),
        'papersCheckedCount': research_result.get('papersCheckedCount', 0) + len(library_corpus),
        'aiAnalysis': ai_analysis,
        'citationAnalysis': citation_analysis,
        'heatmapData': heatmap_data,
        'sourceComparisons': source_comparisons
    }


def analyze_ai_writing_detailed(
    submitted_text: str,
    matches: list[dict],
    overall_ai: float,
    human_pct: float,
    ai_verdict: str,
    ai_status: str = 'COMPLETED',
    doc_stats: dict | None = None
) -> dict:
    """Feature 3: Detailed linguistic AI writing analysis with explicit uncertainty notice."""
    sentences = [m for m in matches if m.get('text')]
    stats = doc_stats or _compute_doc_ai_stats(submitted_text, [m['text'] for m in sentences])
    tokens = tokenize(submitted_text, remove_stopwords=False)
    lexical_diversity = round((len(set(tokens)) / max(1, len(tokens))) * 100.0, 1)

    flagged_passages = []
    for m in sentences:
        if m.get('isAiPattern') or m.get('aiScore', 0) >= 48.0:
            reasons = m.get('aiReasons') or ['Elevated predictability and uniform syntactic cadence']
            flagged_passages.append({
                'sentenceIndex': m['sentenceIndex'],
                'text': m['text'],
                'aiScore': m.get('aiScore', 0),
                'reason': '; '.join(reasons)
            })

    patterns = [
        {
            'metric': 'Sentence Length Burstiness (CV / Std Dev)',
            'value': f"{round(stats['burstinessCV'], 2)} CV ({round(stats['stdDev'], 1)}w)",
            'interpretation': 'Low coefficient of variation (< 0.30) indicates uniform cadence typical of LLM outputs.'
        },
        {
            'metric': 'Lexical Diversity (TTR / Guiraud)',
            'value': f"{lexical_diversity}% ({round(stats['rootTTR'], 1)} root)",
            'interpretation': 'Measures vocabulary richness and repetition across the manuscript.'
        },
        {
            'metric': 'Discourse & Hedging Signals',
            'value': f"{stats.get('clicheCount', 0) + stats.get('structuralCount', stats.get('transitionCount', 0))} markers · {stats.get('hedgingCount', 0)} passive/hedge",
            'interpretation': 'Counts formal transition adverbials, LLM clichés, and passive hedging patterns.'
        }
    ]

    is_inconclusive = ai_status == 'INCONCLUSIVE'
    return {
        'status': ai_status,
        'aiProbabilityPercentage': None if is_inconclusive else round(overall_ai, 2),
        'humanPercentage': None if is_inconclusive else round(human_pct, 2),
        'verdict': ai_verdict,
        'uncertaintyNotice': (
            'Important: AI writing scores are probabilistic estimates of linguistic patterns, NOT definitive proof of AI authorship. '
            'Non-native academic writing, formal templates, and heavily edited drafts can trigger false positives. '
            'AI likelihood is evaluated independently from plagiarism similarity.'
        ),
        'flaggedPassages': flagged_passages[:25],
        'patternsDetected': patterns
    }


def build_heatmap_data(submitted_text: str, matches: list[dict], words_per_page: int = 250) -> dict:
    """Feature 5: Build page-wise similarity breakdown and clickable passage coordinates."""
    pages_map: dict[int, dict] = {}
    running_words = 0

    for m in matches:
        w_count = max(1, len(m['text'].split()))
        page_num = (running_words // words_per_page) + 1
        running_words += w_count

        if page_num not in pages_map:
            pages_map[page_num] = {
                'pageNumber': page_num,
                'totalWords': 0,
                'matchedWords': 0,
                'verbatimWords': 0,
                'paraphraseWords': 0,
                'similarityPercentage': 0.0
            }

        p = pages_map[page_num]
        p['totalWords'] += w_count
        if m.get('matchType') == 'VERBATIM':
            p['matchedWords'] += w_count
            p['verbatimWords'] += w_count
        elif m.get('matchType') == 'PARAPHRASE':
            p['matchedWords'] += w_count
            p['paraphraseWords'] += w_count

        m['pageNumber'] = page_num

    pages = []
    for p_num in sorted(pages_map.keys()):
        p = pages_map[p_num]
        p['similarityPercentage'] = round((p['matchedWords'] / max(1, p['totalWords'])) * 100.0, 1)
        pages.append(p)

    return {
        'wordsPerPage': words_per_page,
        'totalPages': max(1, len(pages)),
        'pages': pages,
        'legend': [
            {'category': 'VERBATIM', 'label': 'Exact / Verbatim Match', 'color': 'rose'},
            {'category': 'PARAPHRASE', 'label': 'Paraphrased / Modified Match', 'color': 'amber'},
            {'category': 'AI_PATTERN', 'label': 'AI-Like Linguistic Pattern', 'color': 'violet'},
            {'category': 'ORIGINAL', 'label': 'No Match Found', 'color': 'sage'}
        ]
    }


def build_side_by_side_comparisons(
    matches: list[dict],
    sources: list[dict],
    corpus_lookup: dict[str, str]
) -> list[dict]:
    """Feature 1: Pair each matching source with aligned uploaded passages and source text."""
    comparisons = []
    palette = ['#4A6B57', '#B45309', '#BE123C', '#1D4ED8', '#6D28D9', '#0F766E']
    for idx, src in enumerate(sources):
        url = src['sourceUrl']
        linked_matches = [
            {
                'sentenceIndex': m['sentenceIndex'],
                'uploadedText': m['text'],
                'sourceExcerpt': m.get('matchedSourceExcerpt') or src.get('matchedText', ''),
                'similarityScore': m['similarityScore'],
                'matchType': m['matchType']
            }
            for m in matches
            if m.get('sourceUrl') == url and m.get('matchType') != 'ORIGINAL'
        ]
        full_source_text = corpus_lookup.get(url) or src.get('matchedText', '')
        comparisons.append({
            'sourceIndex': idx,
            'sourceName': src['sourceName'],
            'sourceUrl': url,
            'matchPercentage': src['matchPercentage'],
            'sourceCategory': src.get('sourceCategory', 'web'),
            'accentColor': palette[idx % len(palette)],
            'sourceDocumentText': full_source_text[:8000],
            'matchedPairs': linked_matches
        })
    return comparisons

