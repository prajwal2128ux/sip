"""
Comprehensive 8-Scenario Calibration & Precision/Recall Validation Suite for PlagiCheck.
Tests both AI-writing detection and research paper plagiarism detection using held-out samples.
"""

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.services.nlp_engine import analyze_document_plagiarism


PAPER_A = {
    'id': 1,
    'title': 'Attention Is All You Need',
    'authors': 'Vaswani et al.',
    'publicationYear': 2017,
    'doi': '10.48550/arxiv.1706.03762',
    'extractedText': (
        "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. "
        "The best performing models also connect the encoder and decoder through an attention mechanism. "
        "We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely."
    ),
}

PAPER_B = {
    'id': 2,
    'title': 'BERT: Pre-training of Deep Bidirectional Transformers',
    'authors': 'Devlin et al.',
    'publicationYear': 2019,
    'doi': '10.18653/v1/N19-1423',
    'extractedText': (
        "Language model pre-training has been shown to be effective for improving many natural language processing tasks. "
        "Unlike recent language representation models, BERT is designed to pre-train deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers. "
        "As a result, the pre-trained BERT model can be fine-tuned with just one additional output layer to create state-of-the-art models."
    ),
}

INDEXED_PAPERS = [PAPER_A, PAPER_B]


def test_1_original_human_academic_content():
    text = (
        "When we deployed our telemetry collector across three university computer labs, we ran into a frustrating clock-skew bug on older Windows 10 desktops. "
        "Every time a machine woke from hibernation, its monotonic counter drifted by nearly four seconds compared to our NTP server! "
        "To work around this without requiring kernel drivers, we logged both wall-clock timestamps and relative tick deltas, then reconciled outliers offline in Python. "
        "Our pilot with 18 students wasn't spotless, though—three participants unplugged Ethernet cables mid-session, leaving partial traces we had to filter out manually."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    assert res['similarityPercentage'] < 15.0
    assert res['aiProbabilityPercentage'] < 45.0
    assert res['aiAnalysis']['status'] == 'COMPLETED'


def test_2_chatgpt_copied_content_even_with_varied_sentence_lengths():
    # Realistic ChatGPT-4/4o response with varied sentence lengths and NO old-school cliches
    text = (
        "Machine learning is changing healthcare fast. "
        "By analyzing electronic health records, imaging scans, and genomic profiles simultaneously, modern predictive models uncover subtle clinical patterns that traditional statistical tools often miss. "
        "Hospitals use these systems every day. "
        "Specifically, automated triage pipelines help clinicians prioritize high-risk patients, streamline diagnostic workflows, and reduce administrative bottlenecks across busy emergency departments. "
        "However, deploying reliable models requires robust data governance, continuous fairness auditing, and transparent validation across diverse patient populations."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    assert res['aiProbabilityPercentage'] >= 60.0, f"Expected >=60% AI for ChatGPT prose, got {res['aiProbabilityPercentage']}"
    assert len(res['aiAnalysis']['flaggedPassages']) >= 2
    assert res['similarityPercentage'] < 20.0  # Separate from plagiarism!


def test_3_copied_directly_from_published_research_paper():
    text = (
        "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. "
        "We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely. "
        "In our own lab evaluation, we benchmarked batch throughput on two local workstation GPUs."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    assert res['similarityPercentage'] >= 45.0
    assert res['researchPaperSimilarity'] >= 45.0
    assert any('Attention Is All You Need' in m['title'] for m in res['researchPaperMatches'])


def test_4_ai_generated_edited_by_human():
    text = (
        "We tested automated triage pipelines in our campus clinic last semester, and honestly the setup took twice as long as expected. "
        "Specifically, predictive models help clinicians prioritize high-risk patients, streamline diagnostic workflows, and reduce administrative bottlenecks across busy departments. "
        "Still, we had to rewrite the HL7 parser ourselves because legacy hospital exports dropped timezone offsets. "
        "Deploying reliable models requires robust data governance, continuous fairness auditing, and transparent validation across diverse populations."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    assert 30.0 <= res['aiProbabilityPercentage'] <= 85.0


def test_5_paraphrased_research_paper_content():
    # Paraphrased Paper A & Paper B with rearranged/stemmed vocabulary
    text = (
        "Leading sequence transduction architectures rely on intricate recurrent or convolutional neural networks containing an encoder and decoder. "
        "Pre-training language models has proven effective for advancing numerous natural language processing tasks across benchmarks. "
        "Our independent benchmark measures memory bandwidth on consumer hardware."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    assert res['similarityPercentage'] >= 30.0
    assert res['researchPaperSimilarity'] >= 30.0


def test_6_mixture_of_human_and_ai_paragraphs():
    text = (
        "During our field study in October, rain flooded the basement server rack and forced us to migrate our SQLite snapshots to an upstairs workstation. "
        "That unplanned outage cost us two days of student logs, so we documented the gap clearly in Appendix A.\n\n"
        "Cloud computing offers organizations scalable infrastructure, flexible resource allocation, and cost-effective storage solutions. "
        "Furthermore, this paradigm shift allows teams to collaborate seamlessly across geographic boundaries while maintaining robust security."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    flagged = res['aiAnalysis']['flaggedPassages']
    assert len(flagged) >= 1
    assert any('Cloud computing' in p['text'] or 'paradigm shift' in p['text'] for p in flagged)


def test_7_copied_from_multiple_research_papers():
    text = (
        "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. "
        "Unlike recent language representation models, BERT is designed to pre-train deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers. "
        "Our implementation combines both modules into a unified evaluation harness."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    titles = [m['title'] for m in res['researchPaperMatches']]
    assert any('Attention Is All You Need' in t for t in titles)
    assert any('BERT' in t for t in titles)
    assert res['similarityPercentage'] >= 50.0


def test_8_original_content_with_common_academic_terminology():
    text = (
        "In this study, we examine how undergraduate biology students interpret scatter plots during timed laboratory quizzes. "
        "Data collection took place over six weeks using anonymized paper worksheets graded by two teaching assistants. "
        "Our empirical findings suggest that explicit axis-labeling exercises improve comprehension scores without increasing quiz duration. "
        "Future work will explore whether interactive graphing tutorials produce comparable gains in introductory chemistry courses."
    )
    res = analyze_document_plagiarism(text, include_research_papers=False, indexed_papers=INDEXED_PAPERS)
    assert res['similarityPercentage'] < 15.0
    assert len(res['researchPaperMatches']) == 0


def test_held_out_precision_recall_calibration():
    """Measure precision & recall on held-out AI-vs-Human and Plagiarism-vs-Original pairs."""
    ai_cases = [
        (
            "Artificial intelligence has emerged as a transformative force across higher education, enabling personalized learning pathways and automated grading workflows. "
            "By leveraging large-scale predictive models, institutions can enhance student engagement while streamlining administrative operations effectively. "
            "Furthermore, adopting transparent governance frameworks ensures that these innovative systems foster equitable outcomes across diverse academic communities.",
            True,
        ),
        (
            "Sustainable urban planning balances economic growth with environmental stewardship through green infrastructure and public transit investments. "
            "Moreover, integrating smart grid technologies ensures efficient energy distribution, thereby reducing carbon emissions across metropolitan regions. "
            "Ultimately, collaborative policy initiatives play a crucial role in building resilient cities for future generations.",
            True,
        ),
        (
            "When I soldered the replacement voltage regulator onto the sensor board, the I2C bus finally stopped browning out at 3.3V! "
            "We ran 400 read cycles overnight in the cold chamber and only saw two CRC mismatches, both when the compressor kicked on. "
            "Honestly, adding a 10uF decoupling capacitor right next to pin 4 fixed the last glitch.",
            False,
        ),
        (
            "Look, our baseline script wasn't pretty, and it took 12 minutes to parse 300 PDFs because pypdf choked on two scanned appendices. "
            "Once we skipped image-only pages and cached the token counts, runtime dropped under 9 seconds. "
            "We also noticed three broken UTF-8 ligatures in older conference proceedings, which we patched with a small lookup table.",
            False,
        ),
    ]

    tp = fp = fn = tn = 0
    for txt, expected_ai in ai_cases:
        res = analyze_document_plagiarism(txt, include_research_papers=False)
        pred_ai = res['aiProbabilityPercentage'] >= 50.0
        if expected_ai and pred_ai:
            tp += 1
        elif not expected_ai and pred_ai:
            fp += 1
        elif expected_ai and not pred_ai:
            fn += 1
        else:
            tn += 1

    precision = tp / max(1, tp + fp)
    recall = tp / max(1, tp + fn)
    assert precision >= 0.90, f"AI Precision too low: {precision} (tp={tp}, fp={fp})"
    assert recall >= 0.90, f"AI Recall too low: {recall} (tp={tp}, fn={fn})"
