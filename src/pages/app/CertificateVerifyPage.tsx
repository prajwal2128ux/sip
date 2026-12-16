import React, { useState } from 'react';
import { BadgeCheck, Search, ShieldCheck, AlertCircle, Info } from 'lucide-react';
import { verifyIntegrityCertificate } from '../../services/advancedApi';
import { IntegrityCertificate } from '../../types';

export const CertificateVerifyPage: React.FC = () => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [certificate, setCertificate] = useState<IntegrityCertificate | null>(null);
  const [error, setError] = useState('');

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    setCertificate(null);
    try {
      const res = await verifyIntegrityCertificate(code);
      setCertificate(res.certificate);
    } catch (err: any) {
      setError(err.message || 'Certificate code could not be verified.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <form onSubmit={handleVerify} className="bg-white border border-[#DCE4DD] rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#EBF1EC] text-[#385343] flex items-center justify-center">
            <BadgeCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#18201B]">Verify Academic Integrity Certificate</h2>
            <p className="text-xs text-[#5B6860]">
              Enter a PlagiCheck certificate reference (e.g. CERT-PC-XXXXXXXXXX) to validate authenticity.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5B6860] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="CERT-PC-..."
              className="w-full pl-9 pr-3 py-2.5 text-xs font-mono border border-[#DCE4DD] rounded-xl focus:outline-none focus:border-[#4A6B57]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-xl cursor-pointer"
          >
            {loading ? 'Verifying...' : 'Verify'}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {certificate && (
        <div className="bg-white border border-[#CFE0D2] rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#EDF2EE] pb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#385343] bg-[#EBF1EC] px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Certificate
              </span>
              <h3 className="text-lg font-bold text-[#18201B] mt-2">{certificate.documentTitle}</h3>
              <p className="text-xs text-[#5B6860]">
                Owner: {certificate.ownerName} ({certificate.ownerEmail})
              </p>
            </div>
            <div className="text-right text-xs">
              <span className="font-mono font-bold text-[#385343] block">{certificate.certificateCode}</span>
              <span className="text-[#5B6860]">
                Issued {new Date(certificate.issuedAt).toLocaleDateString()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
              <span className="text-[10px] uppercase font-semibold text-[#5B6860] block">Similarity</span>
              <span className="text-lg font-bold text-[#18201B]">{certificate.similarityPercentage}%</span>
            </div>
            <div className="p-3 rounded-xl bg-[#EBF1EC] border border-[#CFE0D2]">
              <span className="text-[10px] uppercase font-semibold text-[#385343] block">Unmatched</span>
              <span className="text-lg font-bold text-[#253A2D]">{certificate.originalityPercentage}%</span>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
              <span className="text-[10px] uppercase font-semibold text-[#5B6860] block">AI Signal</span>
              <span className="text-lg font-bold text-[#18201B]">{certificate.aiProbabilityPercentage}%</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <p className="leading-relaxed">{certificate.scopeDisclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
};
