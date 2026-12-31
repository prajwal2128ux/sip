"""
Accuracy, Extraction, Exclusion, and Consistency Benchmark Tests for PlagiCheck.
"""

import io
import os
import sys
import tempfile

import docx

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.security.file_validator import (
    _strip_repeated_pdf_headers_footers,
    clean_extracted_academic_text,
    safe_extract_text,
)
from backend.services.nlp_engine import analyze_document_plagiarism, split_sentences


PAPER_LIBRARY = [
    {
        'id': 101,
        'title': 'Neural Sequence Transduction Architectures',
        'authors': 'Vaswani et al.',
        'publicationYear': 2017,
        'doi': '10.48550/arxiv.1706.03762',
        'extractedText': (
            "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. "
            "The best performing models also connect the encoder and decoder through an attention mechanism. "
            "We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely."
        ),
    }
]


def test_extraction_docx_doc_rtf_and_pdf_normalization():
    with tempfile.TemporaryDirectory() as tmpdir:
        # 1. DOCX extraction (paragraphs + deduplicated table cells + smart quotes)
        docx_path = os.path.join(tmpdir, 'sample.docx')
        d = docx.Document()
        d.add_paragraph('Dr. Smith tested \u201cneural attention\u201d in our lab.')
        tbl = d.add_table(rows=1, cols=2)
        tbl.cell(0, 0).text = 'Metric A'
        tbl.cell(0, 1).text = 'Metric A'
        d.save(docx_path)
        extracted_docx = safe_extract_text(docx_path, '.docx')
        assert '"neural attention"' in extracted_docx
        assert extracted_docx.count('Metric A') == 1

        # 2. Legacy .doc (RTF format)
        rtf_path = os.path.join(tmpdir, 'legacy_rtf.doc')
        with open(rtf_path, 'wb') as f:
            f.write(b'{\\rtf1\\ansi\\deff0 {\\b Academic integrity} requires transparent citation verification across manuscripts.\\par}')
        extracted_rtf = safe_extract_text(rtf_path, '.doc')
        assert 'Academic integrity requires transparent citation verification' in extracted_rtf

        # 3. Legacy .doc (OLE2 binary with UTF-16LE body)
        ole_path = os.path.join(tmpdir, 'legacy_ole.doc')
        body_utf16 = 'Academic plagiarism detection compares submitted passages against indexed research papers.'.encode('utf-16le')
        with open(ole_path, 'wb') as f:
            f.write(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1' + b'\x00' * 32 + body_utf16)
        extracted_ole = safe_extract_text(ole_path, '.doc')
        assert 'Academic plagiarism detection compares submitted passages' in extracted_ole

    # 4. PDF ligature & repeated header/footer stripping
    pages = [
        'Journal of AI Integrity\nFirst page ef\ufb01cient algo-\nrithm results.\nPage 1',
        'Journal of AI Integrity\nSecond page ﬂow analysis.\nPage 2',
        'Journal of AI Integrity\nThird page conclusions.\nPage 3',
    ]
    stripped = _strip_repeated_pdf_headers_footers(pages)
    cleaned = clean_extracted_academic_text('\n\n'.join(stripped))
    assert 'Journal of AI Integrity' not in cleaned
    assert 'Page 1' not in cleaned
    assert 'efficient algorithm' in cleaned
    assert 'flow analysis' in cleaned


def test_abbreviation_aware_sentence_splitting():
    text = "Dr. A. Smith et al. evaluated Fig. 2 on the U.S. dataset. The accuracy improved by 12%."
    sents = split_sentences(text)
    assert len(sents) == 2
    assert sents[0].startswith('Dr. A. Smith et al.')


def test_citations_quotes_and_bibliography_excluded_from_similarity():
    text = (
        'In our campus deployment, we measured latency across twelve lab routers using custom Python probes. '
        'According to Vaswani et al. (2017), "the best performing models also connect the encoder and decoder through an attention mechanism." '
        'Our independent ablation confirmed that caching reduced lookup overhead by 41 percent.\n\n'
        'References\n'
        '[1] Vaswani, A. (2017). Attention Is All You Need. Advances in Neural Information Processing Systems, pp. 5998-6008.'
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=PAPER_LIBRARY)
    assert res['similarityPercentage'] < 15.0, f"Quoted/cited + bibliography inflated similarity: {res}"


def test_exact_partial_paraphrase_and_repeated_scan_consistency():
    # Partial copy (1 exact, 1 paraphrased, 2 original)
    text = (
        "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. "
        "We introduce a simple neural architecture, the Transformer, relying solely on attention mechanisms and eliminating recurrence and convolutions. "
        "We collected our own telemetry logs across three campus computer labs over two weeks. "
        "Every student workstation ran an identical benchmark script under controlled thermal limits."
    )
    res1 = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=PAPER_LIBRARY)
    res2 = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=PAPER_LIBRARY)

    assert res1['similarityPercentage'] >= 35.0
    assert res1['exactMatchPercentage'] > 0.0
    assert res1['paraphrasedMatchPercentage'] > 0.0
    assert len(res1['researchPaperMatches']) >= 1
    assert len(res1['sourceComparisons']) >= 1

    # Strict consistency across repeated scans
    assert res1['similarityPercentage'] == res2['similarityPercentage']
    assert res1['exactMatchPercentage'] == res2['exactMatchPercentage']
    assert res1['paraphrasedMatchPercentage'] == res2['paraphrasedMatchPercentage']
    assert res1['researchPaperSimilarity'] == res2['researchPaperSimilarity']
    assert res1['aiProbabilityPercentage'] == res2['aiProbabilityPercentage']


def test_ai_generated_original_text_not_flagged_as_plagiarism():
    ai_text = (
        "Modern cloud architectures enable organizations to scale distributed workloads efficiently. "
        "Moreover, automated orchestration frameworks streamline deployment pipelines, improve fault tolerance, and optimize resource utilization. "
        "Additionally, standardized observability stacks allow engineering teams to monitor latency, detect anomalies, and maintain operational resilience. "
        "Consequently, enterprises can deliver reliable software services while maintaining strict governance across multi-region environments."
    )
    res = analyze_document_plagiarism(ai_text, include_research_papers=False, indexed_papers=PAPER_LIBRARY)
    assert res['similarityPercentage'] < 15.0
    assert res['aiProbabilityPercentage'] >= 50.0
