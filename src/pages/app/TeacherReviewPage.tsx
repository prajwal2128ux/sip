import React, { useEffect, useState } from 'react';
import { ClipboardCheck, Search, CheckCircle2, Flag, MessageSquare, AlertCircle, Eye } from 'lucide-react';
import {
  fetchTeacherSubmissionDetail,
  fetchTeacherSubmissions,
  submitTeacherReview
} from '../../services/advancedApi';
import { Analysis } from '../../types';

export const TeacherReviewPage: React.FC = () => {
  const [submissions, setSubmissions] = useState<Analysis[]>([]);
  const [selected, setSelected] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [studentFilter, setStudentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [minSimilarity, setMinSimilarity] = useState('');
  const [maxSimilarity, setMaxSimilarity] = useState('');
  const [dateFrom, setDateFrom] = useState('');

  // Review form
  const [reviewStatus, setReviewStatus] = useState<'APPROVED' | 'FLAGGED' | 'REVISION_REQUESTED' | 'PENDING_REVIEW'>('APPROVED');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSubmissions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchTeacherSubmissions({
        student: studentFilter,
        status: statusFilter,
        minSimilarity,
        maxSimilarity,
        dateFrom
      });
      setSubmissions(res.submissions || []);
    } catch (err: any) {
      setError(err.message || 'Access denied or failed to load student submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions();
  }, []);

  const handleInspect = async (id: number) => {
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetchTeacherSubmissionDetail(id);
      setSelected(res.submission);
      setReviewStatus(res.submission.reviewStatus || 'PENDING_REVIEW');
      setFeedback(res.submission.teacherFeedback || '');
    } catch (err: any) {
      setError(err.message || 'Failed to load submission detail.');
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await submitTeacherReview(selected.id, reviewStatus, feedback);
      setSuccessMsg(res.message || 'Review saved.');
      setSelected({ ...selected, reviewStatus, teacherFeedback: feedback });
      setSubmissions((prev) =>
        prev.map((s) => (s.id === selected.id ? { ...s, reviewStatus, teacherFeedback: feedback } : s))
      );
    } catch (err: any) {
      setError(err.message || 'Failed to save review.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-[#EBF1EC] border border-[#CFE0D2] text-[#253A2D] text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#4A6B57]" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-[#4A6B57]" />
          <h2 className="text-sm font-bold text-[#18201B]">Filter Student Submissions</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-[#5B6860] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
              placeholder="Student name, email, or title..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
          >
            <option value="">All Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="APPROVED">Approved</option>
            <option value="FLAGGED">Flagged</option>
            <option value="REVISION_REQUESTED">Revision Requested</option>
          </select>
          <input
            type="number"
            value={minSimilarity}
            onChange={(e) => setMinSimilarity(e.target.value)}
            placeholder="Min Sim %"
            className="px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
          />
          <button
            type="button"
            onClick={loadSubmissions}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg cursor-pointer"
          >
            Apply Filters
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submissions List */}
        <div className="lg:col-span-7 bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6860] mb-3">
            Submissions ({submissions.length})
          </h3>
          {loading ? (
            <p className="text-xs text-[#5B6860] py-8 text-center">Loading submissions...</p>
          ) : submissions.length === 0 ? (
            <p className="text-xs text-[#5B6860] py-8 text-center">No matching student submissions found.</p>
          ) : (
            <div className="divide-y divide-[#EDF2EE]">
              {submissions.map((sub) => (
                <div key={sub.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#18201B] truncate">{sub.title}</p>
                    <p className="text-[11px] text-[#5B6860] truncate">
                      {sub.studentName} ({sub.studentEmail}) · {new Date(sub.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold tabular-nums text-[#18201B]">
                      {sub.similarityPercentage}%
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        sub.reviewStatus === 'APPROVED'
                          ? 'bg-[#EBF1EC] text-[#385343]'
                          : sub.reviewStatus === 'FLAGGED'
                          ? 'bg-rose-50 text-rose-700'
                          : sub.reviewStatus === 'REVISION_REQUESTED'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {sub.reviewStatus || 'PENDING_REVIEW'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleInspect(sub.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-[#DCE4DD] hover:bg-[#EBF1EC] cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Inspect</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Review Inspector Panel */}
        <div className="lg:col-span-5 bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-xs space-y-4">
          {!selected ? (
            <div className="py-12 text-center text-xs text-[#5B6860]">
              Select a student submission on the left to inspect matching passages and leave feedback.
            </div>
          ) : (
            <>
              <div className="border-b border-[#EDF2EE] pb-3">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6B57]">
                  Inspecting Submission #{selected.id}
                </span>
                <h3 className="text-sm font-bold text-[#18201B] mt-0.5">{selected.title}</h3>
                <p className="text-xs text-[#5B6860] mt-0.5">
                  Student: {selected.studentName} · Similarity: {selected.similarityPercentage}% · AI Signal: {selected.aiProbabilityPercentage}%
                </p>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {(selected.matches || []).filter((m) => m.matchType !== 'ORIGINAL').length === 0 ? (
                  <p className="text-xs text-[#5B6860]">No matched passages flagged in this submission.</p>
                ) : (
                  (selected.matches || [])
                    .filter((m) => m.matchType !== 'ORIGINAL')
                    .slice(0, 10)
                    .map((m) => (
                      <div key={m.id} className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#DCE4DD] text-xs space-y-1">
                        <div className="flex justify-between font-semibold text-[10px] text-[#385343]">
                          <span>{m.matchType}</span>
                          <span>{m.similarityScore}% · {m.sourceName || 'Matched Source'}</span>
                        </div>
                        <p className="text-[#18201B]">{m.text}</p>
                      </div>
                    ))
                )}
              </div>

              <form onSubmit={handleSaveReview} className="space-y-3 pt-2 border-t border-[#EDF2EE]">
                <div>
                  <label className="block text-xs font-semibold text-[#3C4941] mb-1">Review Decision</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { val: 'APPROVED', label: 'Approve', icon: CheckCircle2 },
                      { val: 'REVISION_REQUESTED', label: 'Revise', icon: MessageSquare },
                      { val: 'FLAGGED', label: 'Flag', icon: Flag }
                    ].map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setReviewStatus(opt.val as any)}
                          className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                            reviewStatus === opt.val
                              ? 'bg-[#4A6B57] text-white border-[#4A6B57]'
                              : 'bg-white text-[#3C4941] border-[#DCE4DD]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3C4941] mb-1">Instructor Feedback</label>
                  <textarea
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Provide academic integrity notes or citation guidance for the student..."
                    className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving Review...' : 'Submit Review & Feedback'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
