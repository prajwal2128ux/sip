import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Cpu,
  Download,
  Flame,
  Info,
  ShieldCheck
} from 'lucide-react';
import { generateIntegrityCertificate } from '../../services/advancedApi';
import { exportIntegrityCertificatePdf } from '../../services/pdfExport';
import { Analysis, IntegrityCertificate } from '../../types';
import { CertificateQrCode } from './CertificateQrCode';

export type ResultTabKey = 'overview' | 'compare' | 'heatmap' | 'ai' | 'citations' | 'certificate';

interface AdvancedResultTabsProps {
  analysis: Analysis;
  activeTab: ResultTabKey;
  onTabChange: (tab: ResultTabKey) => void;
}

export const ResultTabBar: React.FC<{
  activeTab: ResultTabKey;
  onTabChange: (tab: ResultTabKey) => void;
}> = ({ activeTab, onTabChange }) => {
  const tabs: { key: ResultTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'overview', label: 'Overview & Sources', icon: ShieldCheck },
    { key: 'compare', label: 'Side-by-Side', icon: Columns2 },
    { key: 'heatmap', label: 'Heatmap', icon: Flame },
    { key: 'ai', label: 'AI Analysis', icon: Cpu },
    { key: 'citations', label: 'Citations', icon: BookOpenCheck },
    { key: 'certificate', label: 'Certificate', icon: BadgeCheck }
  ];

  return (
    <div className="flex flex-wrap gap-1.5 bg-white border border-[#DCE4DD] rounded-xl p-1.5 shadow-xs">
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = activeTab === t.key;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onTabChange(t.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? 'bg-[#4A6B57] text-white shadow-xs'
                : 'text-[#4B5850] hover:bg-[#EBF1EC] hover:text-[#18201B]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export const AdvancedResultPanel: React.FC<AdvancedResultTabsProps> = ({
  analysis,
  activeTab
}) => {
  // Feature 1 state: Side-by-side
  const comparisons = analysis.sourceComparisons || [];
  const [selectedSourceIdx, setSelectedSourceIdx] = useState(0);
  const [matchCursor, setMatchCursor] = useState(0);
  const [syncScroll, setSyncScroll] = useState(true);
  const [expandedPair, setExpandedPair] = useState<number | null>(0);
  const leftPaneRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);

  // Feature 5 state: Heatmap
  const matchedSpans = (analysis.matches || []).filter((m) => m.matchType !== 'ORIGINAL' || m.isAiPattern);
  const [heatmapIdx, setHeatmapIdx] = useState(0);
  const [selectedSpan, setSelectedSpan] = useState(matchedSpans[0] || null);

  // Feature 10 state: Certificate
  const [cert, setCert] = useState<IntegrityCertificate | null>(null);
  const [certLoading, setCertLoading] = useState(false);
  const [certError, setCertError] = useState('');

  const handlePaneScroll = (source: 'left' | 'right') => {
    if (!syncScroll) return;
    const from = source === 'left' ? leftPaneRef.current : rightPaneRef.current;
    const to = source === 'left' ? rightPaneRef.current : leftPaneRef.current;
    if (!from || !to) return;
    const maxFrom = Math.max(1, from.scrollHeight - from.clientHeight);
    const ratio = from.scrollTop / maxFrom;
    to.scrollTop = ratio * Math.max(0, to.scrollHeight - to.clientHeight);
  };

  if (activeTab === 'compare') {
    const activeComp = comparisons[selectedSourceIdx];
    const pairs = activeComp?.matchedPairs || [];
    const stepMatch = (dir: number) => {
      if (!pairs.length) return;
      const next = (matchCursor + dir + pairs.length) % pairs.length;
      setMatchCursor(next);
      setExpandedPair(next);
    };

    return (
      <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EE] pb-4">
          <div>
            <h3 className="text-sm font-bold text-[#18201B]">Side-by-Side Source Comparison</h3>
            <p className="text-xs text-[#5B6860]">
              Compare your uploaded manuscript against each detected source with synchronized scrolling.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#385343] cursor-pointer">
            <input
              type="checkbox"
              checked={syncScroll}
              onChange={(e) => setSyncScroll(e.target.checked)}
              className="rounded border-[#CFE0D2] text-[#4A6B57]"
            />
            <span>Synchronize Scrolling</span>
          </label>
        </div>

        {comparisons.length === 0 ? (
          <p className="text-xs text-[#5B6860] py-8 text-center">
            No matching external or repository sources were detected for side-by-side comparison.
          </p>
        ) : (
          <>
            {/* Source Pills */}
            <div className="flex flex-wrap gap-2">
              {comparisons.map((c, idx) => (
                <button
                  key={c.sourceUrl + idx}
                  type="button"
                  onClick={() => {
                    setSelectedSourceIdx(idx);
                    setMatchCursor(0);
                    setExpandedPair(0);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    selectedSourceIdx === idx
                      ? 'bg-[#4A6B57] text-white border-[#4A6B57]'
                      : 'bg-[#F7F8F5] text-[#18201B] border-[#DCE4DD] hover:bg-[#EBF1EC]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.accentColor }} />
                  <span className="truncate max-w-[220px]">{c.sourceName}</span>
                  <span className="font-mono">({c.matchPercentage}%)</span>
                </button>
              ))}
            </div>

            {activeComp && (
              <>
                <div className="flex items-center justify-between text-xs bg-[#F7F8F5] px-4 py-2 rounded-xl border border-[#DCE4DD]">
                  <span>
                    Source: <strong className="text-[#18201B]">{activeComp.sourceName}</strong> ({activeComp.matchPercentage}% match)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#5B6860]">
                      Match {pairs.length ? matchCursor + 1 : 0} of {pairs.length}
                    </span>
                    <button type="button" onClick={() => stepMatch(-1)} className="p-1 rounded border border-[#DCE4DD] bg-white cursor-pointer">
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => stepMatch(1)} className="p-1 rounded border border-[#DCE4DD] bg-white cursor-pointer">
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Synchronized Dual Panes */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="border border-[#DCE4DD] rounded-xl overflow-hidden">
                    <div className="px-4 py-2 bg-[#F2F5F2] border-b border-[#DCE4DD] text-xs font-bold text-[#18201B]">
                      Uploaded Document ({analysis.title})
                    </div>
                    <div
                      ref={leftPaneRef}
                      onScroll={() => handlePaneScroll('left')}
                      className="p-4 h-72 overflow-y-auto text-xs leading-relaxed text-[#3C4941] space-y-2"
                    >
                      {(analysis.matches || []).map((m) => {
                        const isMatchedToThis = m.sourceUrl === activeComp.sourceUrl && m.matchType !== 'ORIGINAL';
                        return (
                          <span
                            key={m.id}
                            className={isMatchedToThis ? 'px-1 rounded font-medium text-[#18201B]' : ''}
                            style={isMatchedToThis ? { backgroundColor: `${activeComp.accentColor}22`, borderBottom: `2px solid ${activeComp.accentColor}` } : undefined}
                          >
                            {m.text}{' '}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border border-[#DCE4DD] rounded-xl overflow-hidden">
                    <div className="px-4 py-2 bg-[#F2F5F2] border-b border-[#DCE4DD] text-xs font-bold text-[#18201B]">
                      Matching Source ({activeComp.sourceName})
                    </div>
                    <div
                      ref={rightPaneRef}
                      onScroll={() => handlePaneScroll('right')}
                      className="p-4 h-72 overflow-y-auto text-xs leading-relaxed text-[#3C4941] whitespace-pre-wrap"
                    >
                      {activeComp.sourceDocumentText}
                    </div>
                  </div>
                </div>

                {/* Expandable Match Sections */}
                {pairs.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6860]">
                      Aligned Matching Passages ({pairs.length})
                    </h4>
                    {pairs.map((p, idx) => (
                      <div key={idx} className="border border-[#DCE4DD] rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedPair(expandedPair === idx ? null : idx)}
                          className="w-full px-4 py-2.5 bg-[#FAFBF9] flex items-center justify-between text-xs font-semibold text-left cursor-pointer"
                        >
                          <span className="truncate pr-4">
                            Passage #{p.sentenceIndex + 1} · {p.matchType} ({p.similarityScore}%)
                          </span>
                          <span className="text-[#4A6B57] shrink-0">{expandedPair === idx ? 'Collapse' : 'Expand'}</span>
                        </button>
                        {expandedPair === idx && (
                          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-white border-t border-[#EDF2EE]">
                            <div>
                              <span className="text-[10px] font-bold uppercase text-[#5B6860] block mb-1">Your Text</span>
                              <p className="text-[#18201B]">{p.uploadedText}</p>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold uppercase text-[#385343] block mb-1">Source Excerpt</span>
                              <p className="text-[#3C4941]">{p.sourceExcerpt}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    );
  }

  if (activeTab === 'heatmap') {
    const pages = analysis.heatmapData?.pages || [];
    const navPassages = (dir: number) => {
      if (!matchedSpans.length) return;
      const next = (heatmapIdx + dir + matchedSpans.length) % matchedSpans.length;
      setHeatmapIdx(next);
      setSelectedSpan(matchedSpans[next]);
    };

    return (
      <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EE] pb-4">
          <div>
            <h3 className="text-sm font-bold text-[#18201B]">Document Plagiarism Heatmap</h3>
            <p className="text-xs text-[#5B6860]">Click any highlighted passage to inspect its source attribution.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-200 border border-rose-400" />Exact Match</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-200 border border-amber-400" />Paraphrase</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-violet-200 border border-violet-400" />AI Pattern</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#EBF1EC] border border-[#CFE0D2]" />Original</span>
          </div>
        </div>

        {/* Page-wise distribution */}
        {pages.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6860]">Page-Wise Similarity Distribution</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {pages.map((pg) => (
                <div key={pg.pageNumber} className="p-2.5 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD] text-xs">
                  <div className="flex justify-between font-semibold text-[#18201B] mb-1">
                    <span>Page {pg.pageNumber}</span>
                    <span>{pg.similarityPercentage}%</span>
                  </div>
                  <div className="h-1.5 bg-[#E3EBE4] rounded-full overflow-hidden">
                    <div className="h-full bg-[#4A6B57]" style={{ width: `${Math.min(100, pg.similarityPercentage)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 p-4 rounded-xl bg-[#FAFBF9] border border-[#DCE4DD] text-xs leading-relaxed space-x-1">
            {(analysis.matches || []).map((m) => {
              const cls =
                m.matchType === 'VERBATIM'
                  ? 'bg-rose-100 border-b-2 border-rose-500 text-slate-900 cursor-pointer'
                  : m.matchType === 'PARAPHRASE'
                  ? 'bg-amber-100 border-b-2 border-amber-500 text-slate-900 cursor-pointer'
                  : m.isAiPattern
                  ? 'bg-violet-100 border-b-2 border-violet-400 text-slate-900 cursor-pointer'
                  : 'text-[#3C4941]';
              return (
                <span
                  key={m.id}
                  onClick={() => (m.matchType !== 'ORIGINAL' || m.isAiPattern) && setSelectedSpan(m)}
                  className={`px-0.5 rounded ${cls}`}
                >
                  {m.text}{' '}
                </span>
              );
            })}
          </div>

          <div className="lg:col-span-4 p-4 rounded-xl bg-white border border-[#DCE4DD] space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#18201B]">Passage Inspector</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => navPassages(-1)} className="p-1 rounded border border-[#DCE4DD] cursor-pointer">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => navPassages(1)} className="p-1 rounded border border-[#DCE4DD] cursor-pointer">
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {selectedSpan ? (
              <div className="space-y-2">
                <span className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#EBF1EC] text-[#385343]">
                  {selectedSpan.matchType} · {selectedSpan.similarityScore}%
                </span>
                <p className="font-semibold text-[#18201B]">{selectedSpan.sourceName || 'Linguistic AI Signal'}</p>
                <p className="text-[#4B5850] italic">&ldquo;{selectedSpan.text}&rdquo;</p>
                {selectedSpan.matchedSourceExcerpt && (
                  <p className="text-[11px] text-[#5B6860] border-t border-[#EDF2EE] pt-2">
                    Source excerpt: {selectedSpan.matchedSourceExcerpt}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[#5B6860]">No highlighted passages to inspect.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'ai') {
    const ai = analysis.aiAnalysis;
    const isInconclusive = ai?.status === 'INCONCLUSIVE';
    return (
      <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-5">
        <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {ai?.uncertaintyNotice ||
              'AI writing scores are probabilistic estimates of linguistic patterns, NOT definitive proof of AI authorship. False positives can occur.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
            <span className="text-[10px] font-bold uppercase text-[#5B6860] block">Estimated AI Likelihood</span>
            <span className="text-2xl font-bold text-[#18201B]">
              {isInconclusive ? 'Inconclusive' : `${ai?.aiProbabilityPercentage ?? analysis.aiProbabilityPercentage}%`}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-[#EBF1EC] border border-[#CFE0D2]">
            <span className="text-[10px] font-bold uppercase text-[#385343] block">Human-Like Signal</span>
            <span className="text-2xl font-bold text-[#253A2D]">
              {isInconclusive ? 'Inconclusive' : `${ai?.humanPercentage ?? analysis.humanPercentage ?? 0}%`}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
            <span className="text-[10px] font-bold uppercase text-[#5B6860] block">Assessment</span>
            <span className="text-sm font-bold text-[#18201B]">{ai?.verdict || analysis.aiVerdict}</span>
          </div>
        </div>

        {ai?.patternsDetected?.length ? (
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6860]">Linguistic Pattern Signals</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {ai.patternsDetected.map((p) => (
                <div key={p.metric} className="p-3.5 rounded-xl border border-[#DCE4DD] bg-[#FAFBF9] text-xs space-y-1">
                  <span className="font-bold text-[#18201B] block">{p.metric}</span>
                  <span className="text-sm font-mono font-bold text-[#4A6B57] block">{p.value}</span>
                  <p className="text-[11px] text-[#5B6860]">{p.interpretation}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6860]">
            Passages With AI-Like Linguistic Patterns ({ai?.flaggedPassages?.length || 0})
          </h4>
          {!ai?.flaggedPassages?.length ? (
            <p className="text-xs text-[#5B6860]">No strongly formulaic AI-like passages were flagged.</p>
          ) : (
            <div className="space-y-2">
              {ai.flaggedPassages.map((fp) => (
                <div key={fp.sentenceIndex} className="p-3 rounded-xl border border-violet-200 bg-violet-50/50 text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-violet-900">
                    <span>Sentence #{fp.sentenceIndex + 1}</span>
                    <span>Signal: {fp.aiScore}%</span>
                  </div>
                  <p className="text-[#18201B]">{fp.text}</p>
                  <p className="text-[11px] text-violet-800">{fp.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'citations') {
    const cit = analysis.citationAnalysis;
    return (
      <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-5">
        {!cit ? (
          <p className="text-xs text-[#5B6860] py-8 text-center">Citation verification data is not available for this legacy record.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
                <span className="text-[10px] uppercase font-bold text-[#5B6860] block">Detected Format</span>
                <span className="text-base font-bold text-[#18201B]">{cit.formatDetected}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
                <span className="text-[10px] uppercase font-bold text-[#5B6860] block">In-Text Citations</span>
                <span className="text-base font-bold text-[#18201B]">{cit.inTextCitationsCount}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
                <span className="text-[10px] uppercase font-bold text-[#5B6860] block">Reference Entries</span>
                <span className="text-base font-bold text-[#18201B]">{cit.referencesCount}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EBF1EC] border border-[#CFE0D2]">
                <span className="text-[10px] uppercase font-bold text-[#385343] block">Consistency Score</span>
                <span className="text-base font-bold text-[#253A2D]">{cit.consistencyScore}%</span>
              </div>
            </div>

            {cit.issues.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6860]">Detected Citation Issues</h4>
                {cit.issues.map((iss, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-amber-200 bg-amber-50/60 text-xs text-amber-950">
                    <span className="font-bold mr-2">[{iss.severity}]</span>
                    <span>{iss.message}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-[#DCE4DD] bg-[#FAFBF9] space-y-2">
                <h5 className="font-bold text-[#18201B]">Missing Reference Entries ({cit.missingReferences.length})</h5>
                {cit.missingReferences.length === 0 ? (
                  <p className="text-[#5B6860]">None detected.</p>
                ) : (
                  cit.missingReferences.map((m, i) => (
                    <div key={i} className="p-2 rounded bg-white border border-[#DCE4DD]">
                      <span className="font-mono font-semibold text-rose-700">{m.citation}</span>
                      <p className="text-[11px] text-[#5B6860]">{m.reason}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 rounded-xl border border-[#DCE4DD] bg-[#FAFBF9] space-y-2">
                <h5 className="font-bold text-[#18201B]">Uncited References ({cit.uncitedReferences.length})</h5>
                {cit.uncitedReferences.length === 0 ? (
                  <p className="text-[#5B6860]">None detected.</p>
                ) : (
                  cit.uncitedReferences.map((u, i) => (
                    <div key={i} className="p-2 rounded bg-white border border-[#DCE4DD] text-[11px] text-[#3C4941]">
                      {u.entry}
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 rounded-xl border border-[#DCE4DD] bg-[#FAFBF9] space-y-2">
                <h5 className="font-bold text-[#18201B]">Potentially Missing Citations ({cit.potentiallyMissingCitations.length})</h5>
                {cit.potentiallyMissingCitations.length === 0 ? (
                  <p className="text-[#5B6860]">None detected.</p>
                ) : (
                  cit.potentiallyMissingCitations.map((pm, i) => (
                    <div key={i} className="p-2 rounded bg-white border border-[#DCE4DD] text-[11px]">
                      <p className="text-[#18201B]">{pm.excerpt}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#EBF1EC] border border-[#CFE0D2] text-xs space-y-1">
              <span className="font-bold text-[#253A2D] block">Actionable Suggestions</span>
              {cit.suggestions.map((s, i) => (
                <p key={i} className="text-[#385343]">• {s}</p>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  // Feature 10: Integrity Certificate
  const handleGenerateCert = async () => {
    setCertLoading(true);
    setCertError('');
    try {
      const res = await generateIntegrityCertificate(analysis.id);
      setCert(res.certificate);
    } catch (err: any) {
      setCertError(err.message || 'Could not issue certificate.');
    } finally {
      setCertLoading(false);
    }
  };

  return (
    <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2EE] pb-4">
        <div>
          <h3 className="text-sm font-bold text-[#18201B]">Academic Integrity Certificate</h3>
          <p className="text-xs text-[#5B6860]">
            Issue a verifiable certificate recording similarity, AI signal, and verification scope.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateCert}
          disabled={certLoading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg cursor-pointer"
        >
          <BadgeCheck className="w-4 h-4" />
          <span>{certLoading ? 'Issuing...' : cert ? 'Refresh Certificate' : 'Generate Integrity Certificate'}</span>
        </button>
      </div>

      {certError && <p className="text-xs text-rose-700">{certError}</p>}

      {cert && (
        <div className="p-6 rounded-2xl bg-[#F7F8F5] border-2 border-[#4A6B57] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <CertificateQrCode code={cert.certificateCode} size={96} />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#4A6B57]">
                  Certificate Code: {cert.certificateCode}
                </span>
                <h4 className="text-base font-bold text-[#18201B]">{cert.documentTitle}</h4>
                <p className="text-xs text-[#5B6860]">Owner: {cert.ownerName} ({cert.ownerEmail})</p>
                <p className="text-[11px] text-[#5B6860] mt-1">
                  Scan this unique QR code anytime to verify authenticity.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void exportIntegrityCertificatePdf(cert)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2E4437] hover:bg-[#18201B] rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Certificate PDF</span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p>{cert.scopeDisclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
};
