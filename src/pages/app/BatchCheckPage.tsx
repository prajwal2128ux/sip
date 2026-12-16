import React, { useEffect, useState } from 'react';
import { Layers, Upload, CheckCircle2, AlertCircle, Clock, FileText, ArrowUpRight, Download } from 'lucide-react';
import { createBatchJob, fetchAnalysisByIdApi, fetchBatchDetail, fetchBatches } from '../../services/advancedApi';
import { exportAnalysisPdfDirect } from '../../services/pdfExport';
import { BatchJob, PageRoute } from '../../types';

interface BatchCheckPageProps {
  onNavigate: (page: PageRoute, analysisId?: number) => void;
}

export const BatchCheckPage: React.FC<BatchCheckPageProps> = ({ onNavigate }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [batchTitle, setBatchTitle] = useState('');
  const [includeResearch, setIncludeResearch] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [batches, setBatches] = useState<BatchJob[]>([]);
  const [activeBatch, setActiveBatch] = useState<BatchJob | null>(null);
  const [error, setError] = useState('');

  const loadBatches = async () => {
    try {
      const res = await fetchBatches();
      setBatches(res.batches || []);
      if (!activeBatch && res.batches?.length) {
        setActiveBatch(res.batches[0]);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch batch jobs.');
    }
  };

  useEffect(() => {
    loadBatches();
  }, []);

  // Poll active processing batch every 1.5s until completed
  useEffect(() => {
    if (!activeBatch || activeBatch.status !== 'PROCESSING') return;
    const timer = setInterval(async () => {
      try {
        const res = await fetchBatchDetail(activeBatch.id);
        setActiveBatch(res.batch);
        setBatches((prev) => prev.map((b) => (b.id === res.batch.id ? res.batch : b)));
      } catch {
        // ignore transient poll errors
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [activeBatch?.id, activeBatch?.status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      setError('Select at least one PDF, DOCX, or TXT file.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const fd = new FormData();
      if (batchTitle.trim()) fd.append('title', batchTitle.trim());
      fd.append('includeResearchPapers', String(includeResearch));
      files.forEach((f) => fd.append('files', f));

      const res = await createBatchJob(fd);
      setActiveBatch(res.batch);
      setBatches((prev) => [res.batch, ...prev]);
      setFiles([]);
      setBatchTitle('');
    } catch (err: any) {
      setError(err.message || 'Batch submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (analysisId: number) => {
    try {
      const res = await fetchAnalysisByIdApi(analysisId);
      if (res.analysis) exportAnalysisPdfDirect(res.analysis);
    } catch (err: any) {
      setError(err.message || 'Could not export PDF report.');
    }
  };

  const completedItems = activeBatch?.items?.filter((i) => i.status === 'COMPLETED' && i.similarityPercentage !== null) || [];
  const avgSimilarity = completedItems.length
    ? (completedItems.reduce((acc, i) => acc + (i.similarityPercentage || 0), 0) / completedItems.length).toFixed(1)
    : '0.0';

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#EBF1EC] text-[#385343] flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#18201B]">Multi-Document Batch Checking</h2>
            <p className="text-xs text-[#5B6860]">
              Upload up to 20 PDF, DOCX, or TXT files. Documents are analyzed asynchronously without blocking the workspace.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Batch Title</label>
            <input
              type="text"
              value={batchTitle}
              onChange={(e) => setBatchTitle(e.target.value)}
              placeholder="e.g. CS-401 Midterm Submissions"
              className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Select Files (PDF, DOCX, TXT)</label>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.txt"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="w-full text-xs text-[#3C4941] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#EBF1EC] file:text-[#385343] file:font-semibold"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#3C4941] cursor-pointer">
            <input
              type="checkbox"
              checked={includeResearch}
              onChange={(e) => setIncludeResearch(e.target.checked)}
              className="rounded border-[#CFE0D2] text-[#4A6B57]"
            />
            <span>Include live external academic APIs (slower on large batches)</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{submitting ? 'Queueing Batch...' : `Start Batch Check (${files.length} files)`}</span>
          </button>
        </div>
      </form>

      {activeBatch && (
        <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EDF2EE] pb-4">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6B57]">
                Batch #{activeBatch.id} · {activeBatch.status}
              </span>
              <h3 className="text-base font-bold text-[#18201B]">{activeBatch.title}</h3>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div className="px-3 py-1.5 rounded-lg bg-[#EBF1EC] text-[#385343] font-semibold">
                Completed: {activeBatch.completedFiles} / {activeBatch.totalFiles}
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-[#F7F8F5] border border-[#DCE4DD] font-semibold text-[#18201B]">
                Avg Similarity: {avgSimilarity}%
              </div>
              {activeBatch.failedFiles > 0 && (
                <div className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold">
                  Failed: {activeBatch.failedFiles}
                </div>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#EDF2EE]">
            {activeBatch.items.map((item) => (
              <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#4A6B57] shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#18201B] truncate">{item.fileName}</p>
                    {item.errorMessage && <p className="text-[11px] text-rose-600">{item.errorMessage}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {item.status === 'COMPLETED' ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF1EC] text-[#385343] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {item.similarityPercentage}% Similarity
                      </span>
                      {item.analysisId && (
                        <>
                          <button
                            type="button"
                            onClick={() => onNavigate('result', item.analysisId!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DCE4DD] hover:bg-[#EBF1EC] font-semibold text-[#18201B] cursor-pointer"
                          >
                            <span>View Report</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(item.analysisId!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#4A6B57] text-white hover:bg-[#385343] font-semibold cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                        </>
                      )}
                    </>
                  ) : item.status === 'FAILED' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Failed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-semibold">
                      <Clock className="w-3.5 h-3.5 animate-spin" />
                      {item.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {batches.length > 1 && (
        <div className="bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6860] mb-3">Previous Batches</h3>
          <div className="flex flex-wrap gap-2">
            {batches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setActiveBatch(b)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  activeBatch?.id === b.id
                    ? 'bg-[#4A6B57] text-white border-[#4A6B57]'
                    : 'bg-[#F7F8F5] text-[#18201B] border-[#DCE4DD] hover:bg-[#EBF1EC]'
                }`}
              >
                {b.title} ({b.completedFiles}/{b.totalFiles})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
