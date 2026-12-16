import React, { useEffect, useState } from 'react';
import { BookOpen, Search, Trash2, Upload, FileText, AlertCircle, CheckCircle2 } from 'lucide-react';
import { deleteLibraryPaper, fetchLibraryPapers, uploadLibraryPaper } from '../../services/advancedApi';
import { ResearchPaperItem } from '../../types';

export const ResearchLibraryPage: React.FC = () => {
  const [papers, setPapers] = useState<ResearchPaperItem[]>([]);
  const [total, setTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Upload form
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [publicationYear, setPublicationYear] = useState('');
  const [journal, setJournal] = useState('');
  const [doi, setDoi] = useState('');

  const loadPapers = async (q = searchQuery, yr = yearFilter) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchLibraryPapers(q, yr ? Number(yr) : undefined);
      setPapers(res.papers || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err.message || 'Failed to load research library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPapers('', '');
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a PDF, DOCX, or TXT research paper.');
      return;
    }
    setUploading(true);
    setError('');
    setSuccessMsg('');

    try {
      const fd = new FormData();
      fd.append('file', file);
      if (title.trim()) fd.append('title', title.trim());
      if (authors.trim()) fd.append('authors', authors.trim());
      if (publicationYear.trim()) fd.append('publicationYear', publicationYear.trim());
      if (journal.trim()) fd.append('journal', journal.trim());
      if (doi.trim()) fd.append('doi', doi.trim());

      const res = await uploadLibraryPaper(fd);
      setSuccessMsg(res.message || 'Research paper indexed.');
      setFile(null);
      setTitle('');
      setAuthors('');
      setPublicationYear('');
      setJournal('');
      setDoi('');
      await loadPapers();
    } catch (err: any) {
      setError(err.message || 'Failed to index paper.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError('');
    setSuccessMsg('');
    try {
      await deleteLibraryPaper(id);
      setSuccessMsg('Research paper removed from library index.');
      await loadPapers();
    } catch (err: any) {
      setError(err.message || 'Could not remove paper.');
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

      {/* Upload & Index Form */}
      <form
        onSubmit={handleUpload}
        className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#EBF1EC] text-[#385343] flex items-center justify-center">
            <Upload className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#18201B]">Index Research Paper into Library</h2>
            <p className="text-xs text-[#5B6860]">
              All student submissions are automatically compared against indexed library papers (SHA-256 deduplicated).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Document File (PDF / DOCX / TXT)</label>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-[#3C4941] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#EBF1EC] file:text-[#385343] file:font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Paper Title (Optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Defaults to file name"
              className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Authors</label>
            <input
              type="text"
              value={authors}
              onChange={(e) => setAuthors(e.target.value)}
              placeholder="e.g. Vaswani et al."
              className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Publication Year</label>
            <input
              type="number"
              value={publicationYear}
              onChange={(e) => setPublicationYear(e.target.value)}
              placeholder="2024"
              className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">Journal / Venue</label>
            <input
              type="text"
              value={journal}
              onChange={(e) => setJournal(e.target.value)}
              placeholder="IEEE / NeurIPS / Nature"
              className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3C4941] mb-1">DOI</label>
            <input
              type="text"
              value={doi}
              onChange={(e) => setDoi(e.target.value)}
              placeholder="10.xxxx/xxxxx"
              className="w-full px-3 py-2 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Extracting & Indexing...' : 'Extract & Index Paper'}</span>
          </button>
        </div>
      </form>

      {/* Search & Indexed Library Table */}
      <div className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#4A6B57]" />
            <h2 className="text-sm font-bold text-[#18201B]">Indexed Research Papers ({total})</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5B6860] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadPapers()}
                placeholder="Search title, author, DOI, text..."
                className="pl-8 pr-3 py-1.5 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
              />
            </div>
            <input
              type="number"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              placeholder="Year"
              className="w-20 px-2.5 py-1.5 text-xs border border-[#DCE4DD] rounded-lg focus:outline-none focus:border-[#4A6B57]"
            />
            <button
              type="button"
              onClick={() => loadPapers()}
              className="px-3 py-1.5 text-xs font-semibold bg-[#EBF1EC] text-[#385343] hover:bg-[#DCE7DE] rounded-lg cursor-pointer"
            >
              Filter
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-[#5B6860] py-6 text-center">Loading indexed research papers...</p>
        ) : papers.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5B6860]">
            <FileText className="w-8 h-8 text-[#B4C5B7] mx-auto mb-2" />
            No research papers indexed yet. Upload a PDF/DOCX above to start building your comparison library.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCE4DD] text-[#5B6860] uppercase text-[10px]">
                <tr>
                  <th className="py-2.5 pr-4">Title</th>
                  <th className="py-2.5 pr-4">Authors</th>
                  <th className="py-2.5 pr-4">Year / Venue</th>
                  <th className="py-2.5 pr-4">Words</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE]">
                {papers.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-semibold text-[#18201B]">
                      {p.title}
                      {p.doi && <span className="block text-[10px] font-mono text-[#5B6860] mt-0.5">DOI: {p.doi}</span>}
                    </td>
                    <td className="py-3 pr-4 text-[#4B5850]">{p.authors}</td>
                    <td className="py-3 pr-4 text-[#4B5850]">
                      {p.publicationYear || '—'} {p.journal ? `· ${p.journal}` : ''}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[#4B5850]">{p.wordCount.toLocaleString()}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        title="Remove from index"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
