"""
Unit and integration tests for Research Paper Plagiarism Detection and 4-channel analysis.
Covers all 5 verification scenarios:
1. Accessible published research paper (exact match)
2. Paraphrased / slightly modified published paper
3. Mixed document (copied + original paragraphs)
4. Genuinely original document
5. Source unavailable (reports verification limitation instead of 100% original)
"""

from unittest.mock import patch
import pytest

from backend.app import create_app
from backend.config import TestConfig
from backend.models import User, db
from backend.security.auth import hash_password
from backend.services.nlp_engine import analyze_document_plagiarism
from backend.services.research_paper_service import (
    _reconstruct_openalex_abstract,
    _score_pair,
    detect_research_paper_plagiarism,
)


@pytest.fixture
def app():
    test_app = create_app(TestConfig)
    with test_app.app_context():
        db.create_all()
        user = User(
            name='Dr. Researcher',
            email='researcher@university.edu',
            password_hash=hash_password('ResearchPass2026!'),
            role='Faculty / Researcher',
            institution='Computer Science',
        )
        db.session.add(user)
        db.session.commit()
        yield test_app
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()


def _auth_header(client):
    res = client.post('/api/v1/auth/login', json={
        'email': 'researcher@university.edu',
        'password': 'ResearchPass2026!',
    })
    data = res.get_json()
    verify = client.post('/api/v1/auth/verify-otp', json={
        'tempToken': data['tempToken'],
        'otp': data['devOtp'],
    })
    token = verify.get_json()['tokens']['accessToken']
    return {'Authorization': f'Bearer {token}'}


def _mock_openalex_attention_paper():
    return {
        'results': [
            {
                'id': 'https://openalex.org/W2626778328',
                'doi': 'https://doi.org/10.48550/arxiv.1706.03762',
                'title': 'Attention Is All You Need',
                'publication_year': 2017,
                'authorships': [{'author': {'display_name': 'Ashish Vaswani'}}],
                'primary_location': {'source': {'display_name': 'NeurIPS'}},
                'open_access': {'oa_url': None},
                'abstract_inverted_index': {
                    'The': [0], 'dominant': [1], 'sequence': [2], 'transduction': [3],
                    'models': [4], 'are': [5], 'based': [6], 'on': [7],
                    'complex': [8], 'recurrent': [9], 'or': [10], 'convolutional': [11],
                    'neural': [12], 'networks': [13], 'that': [14], 'include': [15],
                    'an': [16], 'encoder': [17], 'and': [18], 'a': [19], 'decoder.': [20],
                    'We': [21], 'propose': [22], 'a': [23], 'new': [24], 'simple': [25],
                    'network': [26], 'architecture,': [27], 'the': [28], 'Transformer,': [29],
                    'based': [30], 'solely': [31], 'on': [32], 'attention': [33], 'mechanisms.': [34]
                }
            }
        ]
    }


def test_openalex_abstract_reconstruction():
    inverted = {'Transformer': [0], 'models': [1], 'improve': [2], 'translation': [3]}
    assert _reconstruct_openalex_abstract(inverted) == 'Transformer models improve translation'


def test_1_accessible_published_paper_exact_match(app):
    app.config['ENABLE_RESEARCH_PAPER_CHECK'] = True
    uploaded = (
        'The dominant sequence transduction models are based on complex recurrent or convolutional '
        'neural networks that include an encoder and a decoder. We propose a new simple network '
        'architecture, the Transformer, based solely on attention mechanisms.'
    )
    with patch(
        'backend.services.research_paper_service._http_get_json',
        side_effect=lambda url, **kw: (_mock_openalex_attention_paper(), None) if 'openalex.org' in url else (None, 'unavailable')
    ), patch('backend.services.research_paper_service._http_get_bytes', return_value=(None, 'unavailable')):
        with app.app_context():
            res = analyze_document_plagiarism(uploaded, include_research_papers=True)
            assert res['verificationStatus'] == 'MATCH_FOUND'
            assert res['researchPaperSimilarity'] >= 70.0
            assert res['exactMatchPercentage'] >= 70.0
            assert res['matchingSourcesCount'] >= 1
            assert res['researchPaperMatches'][0]['title'] == 'Attention Is All You Need'
            assert res['researchPaperMatches'][0]['doi'] == '10.48550/arxiv.1706.03762'


def test_2_paraphrased_published_paper_still_detected(app):
    app.config['ENABLE_RESEARCH_PAPER_CHECK'] = True
    paraphrased = (
        'Leading sequence transduction architectures rely on intricate recurrent or convolutional '
        'neural networks containing an encoder and decoder. Our work introduces a simple Transformer '
        'network design relying entirely on attention mechanisms.'
    )
    with patch(
        'backend.services.research_paper_service._http_get_json',
        side_effect=lambda url, **kw: (_mock_openalex_attention_paper(), None) if 'openalex.org' in url else (None, 'unavailable')
    ), patch('backend.services.research_paper_service._http_get_bytes', return_value=(None, 'unavailable')):
        with app.app_context():
            res = detect_research_paper_plagiarism(paraphrased)
            assert res['matchingSourcesCount'] >= 1
            assert res['researchPaperSimilarity'] > 0.0
            assert res['paraphrasedMatchPercentage'] > 0.0 or res['exactMatchPercentage'] > 0.0


def test_3_mixed_copied_and_original_paragraphs(app):
    app.config['ENABLE_RESEARCH_PAPER_CHECK'] = True
    mixed = (
        'The dominant sequence transduction models are based on complex recurrent or convolutional '
        'neural networks that include an encoder and a decoder.\n\n'
        'In our chemistry laboratory, we calibrated volumetric pipettes using distilled water at '
        'twenty degrees Celsius to measure mass accuracy across five trials.'
    )
    with patch(
        'backend.services.research_paper_service._http_get_json',
        side_effect=lambda url, **kw: (_mock_openalex_attention_paper(), None) if 'openalex.org' in url else (None, 'unavailable')
    ), patch('backend.services.research_paper_service._http_get_bytes', return_value=(None, 'unavailable')):
        with app.app_context():
            res = analyze_document_plagiarism(mixed, include_research_papers=True)
            assert 20.0 <= res['researchPaperSimilarity'] <= 80.0
            assert len(res['researchPaperMatches']) == 1
            assert len(res['researchPaperMatches'][0]['matchedPassages']) == 1


def test_4_genuinely_original_document_no_unsupported_matches(app):
    app.config['ENABLE_RESEARCH_PAPER_CHECK'] = True
    original = (
        'My grandmother baked cardamom bread every Sunday morning while rain tapped against the '
        'kitchen windowpanes. Afterwards we walked down the gravel lane to feed the goats.'
    )
    with patch(
        'backend.services.research_paper_service._http_get_json',
        side_effect=lambda url, **kw: (_mock_openalex_attention_paper(), None) if 'openalex.org' in url else (None, 'unavailable')
    ), patch('backend.services.research_paper_service._http_get_bytes', return_value=(None, 'unavailable')):
        with app.app_context():
            res = analyze_document_plagiarism(original, include_research_papers=True)
            assert res['verificationStatus'] == 'NO_MATCH_IN_CHECKED_SOURCES'
            assert res['researchPaperSimilarity'] == 0.0
            assert res['matchingSourcesCount'] == 0


def test_5_source_unavailable_reports_verification_limitation(app):
    app.config['ENABLE_RESEARCH_PAPER_CHECK'] = True
    sample = (
        'Self-attention architectures enable parallel sequence modeling in natural language processing '
        'tasks across large corpora without recurrent bottlenecks.'
    )
    with patch('backend.services.research_paper_service._http_get_json', return_value=(None, 'rate_limited')), \
         patch('backend.services.research_paper_service._http_get_bytes', return_value=(None, 'unavailable')):
        with app.app_context():
            result = detect_research_paper_plagiarism(sample)
            assert result['verificationStatus'] == 'UNVERIFIED_SOURCE_UNAVAILABLE'
            assert result['sourcesCheckedCount'] == 0
            assert result['researchPaperMatches'] == []
            assert len(result['researchSourceStatuses']) == 5


def test_four_channel_analysis_endpoint_and_persistence(app, client):
    headers = _auth_header(client)
    app.config['ENABLE_RESEARCH_PAPER_CHECK'] = True
    with patch(
        'backend.services.research_paper_service._http_get_json',
        side_effect=lambda url, **kw: (_mock_openalex_attention_paper(), None) if 'openalex.org' in url else (None, 'unavailable')
    ), patch('backend.services.research_paper_service._http_get_bytes', return_value=(None, 'unavailable')):
        res = client.post(
            '/api/v1/analyses',
            headers=headers,
            json={
                'title': 'Transformer Study',
                'submittedText': (
                    'The dominant sequence transduction models are based on complex recurrent or convolutional '
                    'neural networks that include an encoder and a decoder. '
                    'This sentence is completely original and discusses laboratory glassware calibration.'
                ),
                'includeResearchPapers': True,
            },
        )
        assert res.status_code == 201
        payload = res.get_json()['analysis']
        assert payload['verificationStatus'] == 'MATCH_FOUND'
        assert payload['researchPaperSimilarity'] > 0
        assert payload['exactMatchPercentage'] > 0
        assert payload['matchingSourcesCount'] >= 1
        assert len(payload['researchPaperMatches']) == 1

        get_res = client.get(f"/api/v1/analyses/{payload['id']}", headers=headers)
        assert get_res.status_code == 200
        fetched = get_res.get_json()['analysis']
        assert fetched['researchPaperSimilarity'] == payload['researchPaperSimilarity']
        assert fetched['verificationStatus'] == 'MATCH_FOUND'
