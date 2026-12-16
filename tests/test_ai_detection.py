"""
Tests for PlagiCheck's AI Content vs. Human Authorship Analysis.
Verifies all 5 required scenarios produce distinct, linguistically grounded results.
"""

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.services.nlp_engine import analyze_document_plagiarism


HUMAN_ACADEMIC_TEXT = (
    "When we first wired up the telemetry daemon on our lab machines, it kept crashing whenever a laptop went to sleep. "
    "Why? Because Windows drops socket handles silently! After three late nights debugging kernel power events, "
    "we rewrote the reconnect loop using exponential backoff (starting at 150ms, capped at 8s). "
    "Our small pilot with 14 undergrads wasn't perfect, though—two students turned off Wi-Fi mid-lecture, which skewed their idle logs. "
    "Still, we didn't want to fake cleaner numbers, so we kept those noisy traces in Table 2."
)

AI_GENERATED_ACADEMIC_TEXT = (
    "In today's fast-paced digital world, artificial intelligence plays a pivotal role in transforming modern educational methodologies. "
    "Moreover, automated assessment frameworks are widely utilized to evaluate student submissions with remarkable precision and consistency. "
    "Furthermore, it is important to note that natural language processing models serve as a cornerstone for scalable academic integrity. "
    "Consequently, institutions are increasingly adopting sophisticated computational pipelines to foster a culture of ethical scholarship. "
    "Ultimately, navigating the complexities of digital authorship requires a multifaceted approach that balances innovation with transparency."
)

PARAPHRASED_AI_TEXT = (
    "Modern computational systems are increasingly deployed across university departments to support large-scale manuscript evaluation. "
    "Additionally, structured linguistic pipelines are commonly designed to examine stylistic consistency throughout academic submissions. "
    "Consequently, institutional review boards are frequently adopting automated screening tools to streamline editorial workflows. "
    "Furthermore, balanced evaluation frameworks are typically implemented to monitor textual patterns across diverse scholarly disciplines. "
    "Overall, these emerging technological strategies are widely recognized as essential for maintaining consistent academic standards."
)

MIXED_HUMAN_AI_TEXT = (
    "We tested three different chunking sizes on our 2024 thesis corpus, and honestly, the 512-token window felt way too noisy. "
    "Our advisor suggested trimming stopword-heavy headers first, which cut false alarms in half! "
    "Moreover, automated assessment frameworks are widely utilized to evaluate student submissions with remarkable precision and consistency. "
    "Furthermore, it is important to note that natural language processing models serve as a cornerstone for scalable academic integrity. "
    "In our final test run, latency dropped to 190ms per paper."
)

SHORT_INSUFFICIENT_TEXT = (
    "This short abstract summarizes a preliminary benchmark on distributed caching protocols."
)


def test_ai_detection_five_scenarios():
    human_res = analyze_document_plagiarism(HUMAN_ACADEMIC_TEXT, include_research_papers=False)
    ai_res = analyze_document_plagiarism(AI_GENERATED_ACADEMIC_TEXT, include_research_papers=False)
    para_ai_res = analyze_document_plagiarism(PARAPHRASED_AI_TEXT, include_research_papers=False)
    mixed_res = analyze_document_plagiarism(MIXED_HUMAN_AI_TEXT, include_research_papers=False)
    short_res = analyze_document_plagiarism(SHORT_INSUFFICIENT_TEXT, include_research_papers=False)

    # 1. Human-written academic content: low AI likelihood (< 40%)
    assert human_res['aiAnalysis']['status'] == 'COMPLETED'
    assert human_res['aiProbabilityPercentage'] < 40.0
    assert human_res['humanPercentage'] > 60.0

    # 2. AI-generated academic content: high AI likelihood (>= 65%) and flagged sentences with reasons
    assert ai_res['aiAnalysis']['status'] == 'COMPLETED'
    assert ai_res['aiProbabilityPercentage'] >= 65.0
    assert len(ai_res['aiAnalysis']['flaggedPassages']) >= 3
    assert all(p['reason'] for p in ai_res['aiAnalysis']['flaggedPassages'])

    # 3. Paraphrased AI content (no verbatim clichés): still elevated (> human, not 0%)
    assert para_ai_res['aiAnalysis']['status'] == 'COMPLETED'
    assert para_ai_res['aiProbabilityPercentage'] > human_res['aiProbabilityPercentage']
    assert para_ai_res['aiProbabilityPercentage'] >= 40.0

    # 4. Mixed human-edited + AI content: falls between human and pure AI
    assert mixed_res['aiAnalysis']['status'] == 'COMPLETED'
    assert human_res['aiProbabilityPercentage'] < mixed_res['aiProbabilityPercentage'] < ai_res['aiProbabilityPercentage']

    # 5. Short document with insufficient text: Inconclusive (not 100% Human)
    assert short_res['aiAnalysis']['status'] == 'INCONCLUSIVE'
    assert 'Inconclusive' in short_res['aiVerdict']
    assert short_res['aiAnalysis']['aiProbabilityPercentage'] is None
    assert short_res['aiAnalysis']['humanPercentage'] is None

    # 6. Probabilistic disclaimer always present & plagiarism remains independent
    assert 'NOT definitive proof' in ai_res['aiAnalysis']['uncertaintyNotice']
    assert ai_res['similarityPercentage'] < 25.0  # high AI does not force high plagiarism
