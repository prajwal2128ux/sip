/**
 * ResultPage Component - Plagiarism Analysis Result
 *
 * Implements:
 * - Similarity Score, Originality Score, Words Analyzed, Sources Found, Processing Time
 * - Submitted Text with Matched Portions (Red/orange = matched, Green = original, Neutral = normal)
 * - Reference Sources (Title, URL, Match %, Matched text/excerpt)
 * - Buttons: "Check Another Text", "View Detailed Report", "Download Report"
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileSearch,
  Download,
  FileText,
  Clock,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  ArrowLeft,
  Share2,
  Printer,
  BookOpen,
  Globe,
  Database,
  GraduationCap,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { HighlightedText } from '../../components/common/HighlightedText';
import { ScoreCard } from '../../components/common/ScoreCard';
import { SourceCard } from '../../components/common/SourceCard';
import { AdvancedResultPanel, ResultTabBar, ResultTabKey } from '../../components/common/AdvancedResultTabs';
import { CircularScoreRing } from '../../components/ui/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { fetchAnalysisByIdApi } from '../../services/advancedApi';
import { dbService } from '../../services/dbStore';
import { exportAnalysisPdfDirect, generateAndDownloadPdf } from '../../services/pdfExport';
import { Analysis, PageRoute } from '../../types';

interface ResultPageProps {
  analysisId?: number;
  onNavigate: (page: PageRoute, analysisId?: number) => void;
}

export const ResultPage: React.FC<ResultPageProps> = ({ analysisId, onNavigate }) => {
  const { user } = useAuth();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [selectedSourceUrl, setSelectedSourceUrl] = useState<string | null>(null);
  const [selectedPaperIdx, setSelectedPaperIdx] = useState<number | null>(0);
  const [activeTab, setActiveTab] = useState<ResultTabKey>('overview');

  useEffect(() => {
    if (analysisId) {
      const found = dbService.getAnalysisById(analysisId);
      if (found && (found.aiAnalysis || found.heatmapData || found.citationAnalysis)) {
        setAnalysis(found);
        return;
      }
      fetchAnalysisByIdApi(analysisId)
        .then((res) => {
          if (res.analysis) setAnalysis(res.analysis);
        })
        .catch(() => {
          if (found) setAnalysis(found);
        });
      return;
    }
    // Fallback to most recent analysis
    const list = dbService.getAnalyses(user?.id);
    if (list.length > 0) {
      setAnalysis(list[0]);
    }
  }, [analysisId, user]);

  if (!analysis) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-xs">
        <FileSearch className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-900">Analysis Record Not Found</h3>
        <p className="text-xs text-slate-700 mt-1 max-w-sm mx-auto">
          Please run a new check or select an analysis from your history.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('checker')}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700"
        >
          Go to Checker
        </button>
      </div>
    );
  }

  const isHighRisk = analysis.similarityPercentage > 35;
  const isModerateRisk = analysis.similarityPercentage > 15 && analysis.similarityPercentage <= 35;

  const handleDownloadPdf = () => {
    const report = dbService.getReportByAnalysisId(analysis.id);
    if (report && (report.reportData?.analysis?.aiAnalysis || !analysis.aiAnalysis)) {
      generateAndDownloadPdf(report, user);
    } else {
      exportAnalysisPdfDirect(analysis, user);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar & Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                Analysis #{analysis.id}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-[11px] text-slate-700">
                {new Date(analysis.createdAt).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {analysis.title || 'Plagiarism Analysis Results'}
            </h2>
          </div>

          {/* Three Required Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('checker')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Check Another Text</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('detailed-report', analysis.id)}
              className="px-3.5 py-2 text-xs font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Detailed Report</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Report</span>
            </button>
          </div>
        </div>
      </div>

      {/* Teacher Review Feedback Banner (Feature 8) */}
      {(analysis.teacherFeedback || (analysis.reviewStatus && analysis.reviewStatus !== 'PENDING_REVIEW')) && (
        <div
          className={`rounded-xl p-4 border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            analysis.reviewStatus === 'APPROVED'
              ? 'bg-[#EBF1EC] border-[#CFE0D2] text-[#253A2D]'
              : analysis.reviewStatus === 'FLAGGED'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div>
            <span className="font-bold uppercase tracking-wider text-[10px] block">
              Instructor Review Status: {analysis.reviewStatus}
            </span>
            {analysis.teacherFeedback && <p className="mt-1">{analysis.teacherFeedback}</p>}
          </div>
          {analysis.reviewedAt && (
            <span className="text-[11px] opacity-80 shrink-0">
              Reviewed {new Date(analysis.reviewedAt).toLocaleDateString()}
            </span>
          )}
        </div>
      )}

      {/* Advanced Feature Tab Switcher */}
      <ResultTabBar activeTab={activeTab} onTabChange={setActiveTab} />

      {/* 5 Core Required Metrics */}
      {/* Core Required Metrics & Dual AI vs Human Scores */}
      {(() => {
        const isInconclusive = analysis.aiAnalysis?.status === 'INCONCLUSIVE';
        const aiScore = isInconclusive ? 0 : (analysis.aiProbabilityPercentage ?? 0);
        const humanScore = isInconclusive ? 0 : (analysis.humanPercentage ?? Math.max(0, 100 - aiScore));
        const aiFlaggedCount = analysis.matches.filter((m) => m.isAiPattern).length;
        const humanSentencesCount = Math.max(0, analysis.sentenceCount - aiFlaggedCount);

        return (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              <ScoreCard
                label="Overall Similarity"
                value={`${analysis.similarityPercentage}%`}
                subtext={isHighRisk ? 'High Match Risk' : isModerateRisk ? 'Moderate Match' : 'Low Overlap'}
                variant={isHighRisk ? 'rose' : isModerateRisk ? 'amber' : 'emerald'}
              />

              <ScoreCard
                label="Research Papers"
                value={`${analysis.researchPaperSimilarity ?? 0}%`}
                subtext={`${(analysis.researchPaperMatches || []).length} paper match(es)`}
                variant={(analysis.researchPaperSimilarity ?? 0) >= 25 ? 'rose' : (analysis.researchPaperSimilarity ?? 0) > 0 ? 'amber' : 'blue'}
              />

              <ScoreCard
                label="Web Content"
                value={`${analysis.webSimilarity ?? 0}%`}
                subtext="Online & wiki sources"
                variant={(analysis.webSimilarity ?? 0) >= 25 ? 'rose' : (analysis.webSimilarity ?? 0) > 0 ? 'amber' : 'neutral'}
              />

              <ScoreCard
                label="Existing Database"
                value={`${analysis.databaseSimilarity ?? 0}%`}
                subtext="Internal corpus match"
                variant={(analysis.databaseSimilarity ?? 0) >= 25 ? 'rose' : (analysis.databaseSimilarity ?? 0) > 0 ? 'amber' : 'neutral'}
              />

              <ScoreCard
                label="AI Likelihood"
                value={isInconclusive ? 'Inconclusive' : `${aiScore}%`}
                subtext={
                  isInconclusive
                    ? 'Insufficient text (<50 words)'
                    : aiScore >= 65
                    ? 'High AI Likelihood'
                    : aiScore >= 40
                    ? 'Mixed / AI-Assisted'
                    : 'Low AI Likelihood'
                }
                variant={isInconclusive ? 'neutral' : aiScore >= 65 ? 'rose' : aiScore >= 40 ? 'amber' : 'neutral'}
              />

              <ScoreCard
                label="Originality"
                value={`${analysis.originalityPercentage}%`}
                subtext={
                  analysis.verificationStatus === 'UNVERIFIED_SOURCE_UNAVAILABLE'
                    ? 'Unverified (APIs unavailable)'
                    : `Exact: ${analysis.exactMatchPercentage ?? 0}% · Para: ${analysis.paraphrasedMatchPercentage ?? 0}%`
                }
                variant={analysis.verificationStatus === 'UNVERIFIED_SOURCE_UNAVAILABLE' ? 'amber' : 'emerald'}
              />
            </div>

            {/* Verification Status & Match Type Breakdown Banner */}
            <div
              className={`rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                analysis.verificationStatus === 'UNVERIFIED_SOURCE_UNAVAILABLE'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : analysis.verificationStatus === 'MATCH_FOUND'
                  ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                  : analysis.verificationStatus === 'PARTIAL_MATCH'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {analysis.verificationStatus === 'UNVERIFIED_SOURCE_UNAVAILABLE' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : analysis.verificationStatus === 'MATCH_FOUND' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-bold block">
                    {analysis.verificationStatus === 'UNVERIFIED_SOURCE_UNAVAILABLE'
                      ? 'Unable to Verify Against Academic Sources (Source Content Unavailable)'
                      : analysis.verificationStatus === 'MATCH_FOUND'
                      ? 'Confirmed Matching Academic / Reference Content Detected'
                      : analysis.verificationStatus === 'PARTIAL_MATCH'
                      ? 'Partial Matching Content Detected'
                      : 'No Match Found in Checked Academic & Reference Sources'}
                  </span>
                  <span className="text-[11px] opacity-90">
                    {analysis.verificationStatus === 'UNVERIFIED_SOURCE_UNAVAILABLE'
                      ? 'Academic APIs could not be reached or were rate-limited. Do not treat this document as verified original.'
                      : `Exact Match: ${analysis.exactMatchPercentage ?? 0}% · Paraphrased Match: ${analysis.paraphrasedMatchPercentage ?? 0}% · Matching Sources: ${analysis.matchingSourcesCount ?? analysis.sources.length} · Academic Sources Checked: ${analysis.sourcesCheckedCount ?? 0} (${analysis.fullTextPapersCount ?? 0} full-text)`}
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-white border border-current/20 shrink-0 self-start sm:self-center">
                {analysis.papersCheckedCount ?? 0} papers inspected
              </span>
            </div>

            {/* Circular Similarity Gauges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <CircularScoreRing
                percentage={analysis.similarityPercentage}
                label="Overall Similarity"
                sublabel={isHighRisk ? 'High Match Risk' : isModerateRisk ? 'Moderate Match' : 'Low Overlap'}
                colorClass={isHighRisk ? 'text-rose-700' : isModerateRisk ? 'text-amber-700' : 'text-emerald-700'}
                strokeColor={isHighRisk ? '#DC2626' : isModerateRisk ? '#D97706' : '#059669'}
              />
              <CircularScoreRing
                percentage={analysis.researchPaperSimilarity ?? 0}
                label="Research Papers"
                sublabel={`${(analysis.researchPaperMatches || []).length} matched paper(s)`}
                colorClass="text-[#1E3A5F]"
                strokeColor="#1E3A5F"
              />
              <CircularScoreRing
                percentage={analysis.webSimilarity ?? 0}
                label="Web & Repository"
                sublabel={`Database: ${analysis.databaseSimilarity ?? 0}%`}
                colorClass="text-blue-700"
                strokeColor="#2563EB"
              />
              <CircularScoreRing
                percentage={aiScore}
                label="AI Probability (Independent)"
                sublabel={`${humanScore}% Human Authored`}
                colorClass="text-purple-700"
                strokeColor="#7C3AED"
              />
            </div>

            {/* Similarity Comparison Visualization & Academic Source Indicators */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-indigo-600" />
                    <span>Multi-Channel Similarity Breakdown</span>
                  </h3>
                  <span className="text-[11px] text-slate-600">
                    {analysis.wordCount.toLocaleString()} words · {analysis.sentenceCount} sentences
                  </span>
                </div>

                <div className="space-y-3">
                  {[
                    { label: 'Research Papers (Academic APIs)', pct: analysis.researchPaperSimilarity ?? 0, bar: 'bg-indigo-600', icon: BookOpen },
                    { label: 'Web Content (Encyclopedia & Web)', pct: analysis.webSimilarity ?? 0, bar: 'bg-blue-500', icon: Globe },
                    { label: 'Existing Database (Internal Corpus)', pct: analysis.databaseSimilarity ?? 0, bar: 'bg-amber-500', icon: Database },
                    { label: 'AI-Generated Content Probability', pct: aiScore, bar: 'bg-purple-600', icon: ShieldCheck }
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700 flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 text-slate-500" />
                            {item.label}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">{item.pct}%</span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <motion.div
                            className={`h-full rounded-full ${item.bar}`}
                            initial={{ width: '0%' }}
                            animate={{ width: `${Math.min(100, Math.max(0, item.pct))}%` }}
                            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Research Paper Sources Checked
                  </h3>
                  <span className="text-[11px] text-slate-600">
                    {analysis.papersCheckedCount ?? 0} paper(s) compared
                  </span>
                </div>

                {(!analysis.researchSourceStatuses || analysis.researchSourceStatuses.length === 0) ? (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    No academic API status recorded for this run (local/offline mode or legacy analysis).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {analysis.researchSourceStatuses.map((st) => {
                      const ok = st.status === 'checked';
                      return (
                        <div
                          key={st.provider}
                          className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                            ok
                              ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                              : 'bg-amber-50/70 border-amber-200 text-amber-950'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <span className="font-semibold block">{st.provider}</span>
                              <span className="text-[11px] opacity-85">{st.message}</span>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white/80 border border-current/20 shrink-0">
                            {st.status === 'checked' ? `${st.papersChecked} checked` : st.status.replace('_', ' ')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* AI vs Human Content Detection Visual Meter */}
            <div
              className={`rounded-xl p-5 border shadow-2xs ${
                aiScore >= 70
                  ? 'bg-purple-50/80 border-purple-200'
                  : aiScore >= 40
                  ? 'bg-amber-50/80 border-amber-200'
                  : 'bg-emerald-50/80 border-emerald-200'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-bold ${
                      aiScore >= 70
                        ? 'bg-purple-600 text-white'
                        : aiScore >= 40
                        ? 'bg-amber-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        AI Content vs. Human Authorship Analysis
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                          aiScore >= 70
                            ? 'bg-purple-200 text-purple-900'
                            : aiScore >= 40
                            ? 'bg-amber-200 text-amber-900'
                            : 'bg-emerald-200 text-emerald-900'
                        }`}
                      >
                        {analysis.aiVerdict || (aiScore >= 70 ? 'High AI Generation' : 'Human Written')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 mt-0.5">
                      {isInconclusive
                        ? 'Analysis Inconclusive: Please submit at least 50 words and 3 sentences for reliable linguistic AI-pattern estimation. AI detection is probabilistic and cannot prove authorship.'
                        : aiScore >= 65
                        ? `Elevated AI linguistic patterns (${aiScore}% AI likelihood, ${humanScore}% human signal). Probabilistic estimate only — not definitive proof of AI authorship.`
                        : aiScore >= 40
                        ? `Mixed writing signals detected (${aiScore}% AI likelihood, ${humanScore}% human signal). Probabilistic estimate only — human editing or formal academic phrasing can overlap.`
                        : `Low AI likelihood (${aiScore}% AI likelihood, ${humanScore}% human signal) with varied sentence cadence and natural phrasing.`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="px-3.5 py-2 rounded-lg bg-white/90 border border-slate-200 text-right">
                    <span className="text-[10px] uppercase font-bold text-purple-700 block">
                      AI Likelihood
                    </span>
                    <span className="text-lg font-extrabold text-purple-900">
                      {isInconclusive ? 'N/A' : `${aiScore}%`}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 rounded-lg bg-white/90 border border-slate-200 text-right">
                    <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                      Human Signal
                    </span>
                    <span className="text-lg font-extrabold text-emerald-900">
                      {isInconclusive ? 'N/A' : `${humanScore}%`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Color Split Progress Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="h-3.5 w-full bg-slate-200 rounded-full overflow-hidden flex shadow-inner">
                  {aiScore > 0 && (
                    <div
                      style={{ width: `${aiScore}%` }}
                      className="bg-purple-600 h-full flex items-center justify-center text-[10px] font-bold text-white transition-all duration-500"
                      title={`Copied from AI: ${aiScore}%`}
                    >
                      {aiScore >= 12 ? `${aiScore}% AI` : ''}
                    </div>
                  )}
                  {humanScore > 0 && (
                    <div
                      style={{ width: `${humanScore}%` }}
                      className="bg-emerald-500 h-full flex items-center justify-center text-[10px] font-bold text-white transition-all duration-500"
                      title={`Human Content: ${humanScore}%`}
                    >
                      {humanScore >= 12 ? `${humanScore}% Human` : ''}
                    </div>
                  )}
                </div>
                <div className="flex justify-between text-[11px] font-medium text-slate-600 px-0.5">
                  <span className="text-purple-700 font-semibold">
                    ● Copied from AI: {aiScore}% ({aiFlaggedCount} sentences)
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    ● Human Authored: {humanScore}% ({humanSentencesCount} sentences)
                  </span>
                </div>
              </div>
            </div>
          </>
        );
      })()}

      {activeTab !== 'overview' ? (
        <AdvancedResultPanel analysis={analysis} activeTab={activeTab} onTabChange={setActiveTab} />
      ) : (
        <>
          {/* Research Paper Matches Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <span>Research Paper Matches ({(analysis.researchPaperMatches || []).length})</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Click any detected academic paper to inspect matched sentences alongside the original source passage.
            </p>
          </div>
          <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-full self-start sm:self-auto">
            Research Similarity: {analysis.researchPaperSimilarity ?? 0}%
          </span>
        </div>

        {!analysis.researchPaperMatches || analysis.researchPaperMatches.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-lg border border-slate-100">
            <BookOpen className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-800">No Matching Research Papers Detected</p>
            <p className="text-[11px] text-slate-600 mt-1 max-w-lg mx-auto">
              Checked against accessible records from OpenAlex, Crossref, Semantic Scholar, and Europe PMC. No significant verbatim or paraphrased passages matched the retrieved academic literature.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {analysis.researchPaperMatches.map((paper, idx) => {
              const isExpanded = selectedPaperIdx === idx;
              return (
                <div
                  key={`${paper.doi || paper.title}-${idx}`}
                  onClick={() => setSelectedPaperIdx(isExpanded ? null : idx)}
                  className={`border rounded-xl p-4 transition-all cursor-pointer ${
                    isExpanded
                      ? 'border-indigo-400 bg-indigo-50/20 ring-2 ring-indigo-100'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                          {paper.provider}
                        </span>
                        {paper.comparisonScope && (
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            paper.comparisonScope === 'full_text'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {paper.comparisonScope === 'full_text' ? 'Full Text Compared' : 'Abstract Compared'}
                          </span>
                        )}
                        {paper.publicationYear && (
                          <span className="text-[11px] font-medium text-slate-600">
                            {paper.publicationYear}
                          </span>
                        )}
                        {paper.venue && (
                          <span className="text-[11px] text-slate-600 italic">
                            · {paper.venue}
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm font-bold text-slate-900">
                        {paper.title}
                      </h4>

                      <p className="text-xs text-slate-700">
                        <span className="font-medium">Authors:</span>{' '}
                        {paper.authors && paper.authors.length > 0 ? paper.authors.join(', ') : 'Unknown'}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
                        {paper.doi && (
                          <span className="font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                            DOI: {paper.doi}
                          </span>
                        )}
                        {paper.sourceUrl && (
                          <a
                            href={paper.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline font-medium"
                          >
                            <span>View Source Paper</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center md:flex-col md:items-end justify-between gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                          paper.similarityPercentage >= 35
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : paper.similarityPercentage >= 15
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}
                      >
                        {paper.similarityPercentage}% Similarity
                      </span>
                      <span className="text-[11px] text-slate-600 flex items-center gap-1">
                        {paper.matchedPassages.length} passage{paper.matchedPassages.length !== 1 ? 's' : ''}
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && paper.matchedPassages.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 pt-3 border-t border-slate-200 space-y-3">
                          {paper.matchedPassages.map((passage, pIdx) => (
                            <div
                              key={pIdx}
                              className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white border border-slate-200 rounded-lg p-3 text-xs"
                            >
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                                    Uploaded Document Passage
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      passage.matchType === 'VERBATIM'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {passage.matchType} · {passage.similarityScore}%
                                  </span>
                                </div>
                                <p className="text-slate-800 bg-rose-50/50 border border-rose-100 rounded p-2 leading-relaxed">
                                  "{passage.uploadedText}"
                                </p>
                              </div>

                              <div>
                                <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block mb-1">
                                  Original Research Paper Passage
                                </span>
                                <p className="text-slate-700 bg-indigo-50/50 border border-indigo-100 rounded p-2 leading-relaxed">
                                  "{passage.originalPassage}"
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Analysis Display: Text with Matched Portions & Reference Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Submitted Text with Matched Portions (8 of 12) */}
        <div className="lg:col-span-8 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Submitted Text with Matched Portions
              </h3>
              <span className="text-xs text-slate-700">
                Click any highlighted passage to inspect source attribution
              </span>
            </div>

            <HighlightedText
              matches={analysis.matches}
              fullText={analysis.submittedText}
              onSelectSource={(url) => setSelectedSourceUrl(url || null)}
            />
          </div>
        </div>

        {/* Right Column: Reference Sources (4 of 12) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Reference Sources ({analysis.sources.length})
              </h3>
              <span className="text-[11px] text-slate-700">Wikipedia & Corpus</span>
            </div>

            {analysis.sources.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-lg border border-slate-100">
                <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-800">No Matched Sources Found</p>
                <p className="text-[11px] text-slate-700 mt-1">
                  The document has passed with 100% originality based on available reference indexes.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {analysis.sources.map((source, idx) => (
                  <SourceCard
                    key={source.id || idx}
                    source={source}
                    index={idx}
                    isSelected={selectedSourceUrl === source.sourceUrl}
                    onSelect={() => setSelectedSourceUrl(source.sourceUrl)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Algorithm & Methodology Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
            <span className="font-bold text-slate-900 block mb-1">
              Methodology & Scoring Math
            </span>
            <p className="text-[11px] text-slate-700 leading-relaxed">
              Similarity is determined through 3-gram & 4-gram shingle comparison alongside TF-IDF cosine distance. Red indicators designate verbatim or near-verbatim overlap (&gt;65%), while amber designates paraphrased sentence structure.
            </p>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
