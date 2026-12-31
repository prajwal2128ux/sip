import React, { useEffect, useState } from 'react';
import { BadgeCheck, Search, ShieldCheck, AlertCircle, Info, Download, ArrowLeft } from 'lucide-react';
import { verifyIntegrityCertificate } from '../../services/advancedApi';
import { exportIntegrityCertificatePdf } from '../../services/pdfExport';
import { IntegrityCertificate } from '../../types';
import { CertificateQrCode } from '../../components/common/CertificateQrCode';

interface CertificateVerifyPageProps {
  publicView?: boolean;
  onBackHome?: () => void;
}

export const CertificateVerifyPage: React.FC<CertificateVerifyPageProps> = ({
  publicView = false,
  onBackHome
}) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [certificate, setCertificate] = useState<IntegrityCertificate | null>(null);
  const [error, setError] = useState('');
  const [isAutoVerify] = useState(() =>
    typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('verify'))
  );

  const runVerify = async (targetCode: string) => {
    const clean = targetCode.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setCertificate(null);
    try {
      const res = await verifyIntegrityCertificate(clean);
      setCertificate(res.certificate);
    } catch (err: any) {
      setError(err.message || 'Certificate code could not be verified.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('verify');
    if (param && param.trim()) {
      setCode(param.trim().toUpperCase());
      runVerify(param.trim());
    }
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    await runVerify(code);
  };

  const content = (
    <div className="max-w-4xl mx-auto space-y-6">
      {publicView && onBackHome && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#4A6B57] text-white flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#18201B] block leading-tight">PlagiCheck</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5B6860]">
                Certificate Verification Portal
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#385343] hover:text-[#18201B] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to PlagiCheck</span>
          </button>
        </div>
      )}

      {/* Search form (kept compact when viewing a scanned certificate) */}
      {(!certificate || !isAutoVerify) && (
        <form onSubmit={handleVerify} className="bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-xs space-y-4">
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
      )}

      {loading && (
        <div className="bg-white border border-[#DCE4DD] rounded-2xl p-10 text-center text-xs text-[#5B6860]">
          Verifying certificate authenticity...
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Standalone Infosys-style Verified Certificate View */}
      {certificate && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#253A2D] bg-[#EBF1EC] border border-[#CFE0D2] px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-4 h-4 text-[#385343]" />
              Verified Authentic Certificate
            </span>
            <button
              type="button"
              onClick={() => void exportIntegrityCertificatePdf(certificate)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2E4437] hover:bg-[#18201B] rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Certificate PDF</span>
            </button>
          </div>

          <div className="bg-[#F7F8F5] border-2 border-[#4A6B57] rounded-2xl p-3 sm:p-5 shadow-sm">
            <div className="border border-[#CFE0D2] rounded-xl p-6 sm:p-10 text-center space-y-6 bg-[#F7F8F5]">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#4A6B57]">
                  PlagiCheck Academic Integrity Platform
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#18201B]">
                  Certificate of Document Verification
                </h1>
                <p className="text-xs sm:text-sm text-[#4B5850]">
                  This record certifies that the manuscript below completed PlagiCheck similarity &amp; linguistic inspection:
                </p>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] break-words">
                  {certificate.documentTitle}
                </h2>
                <p className="text-xs sm:text-sm text-[#385343]">
                  Submitted by: <span className="font-semibold">{certificate.ownerName}</span>
                  {certificate.ownerEmail ? ` (${certificate.ownerEmail})` : ''}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
                <div className="p-4 rounded-xl bg-white border border-[#CFE0D2]">
                  <span className="text-[11px] text-[#5B6860] block">Observed Similarity</span>
                  <span className="text-xl font-bold text-[#2E4437]">{certificate.similarityPercentage}%</span>
                </div>
                <div className="p-4 rounded-xl bg-white border border-[#CFE0D2]">
                  <span className="text-[11px] text-[#5B6860] block">Unmatched Text</span>
                  <span className="text-xl font-bold text-[#2E4437]">{certificate.originalityPercentage}%</span>
                </div>
                <div className="p-4 rounded-xl bg-white border border-[#CFE0D2]">
                  <span className="text-[11px] text-[#5B6860] block">AI Signal Estimate</span>
                  <span className="text-xl font-bold text-[#2E4437]">{certificate.aiProbabilityPercentage}%</span>
                </div>
              </div>

              <p className="text-xs font-semibold text-[#18201B]">
                Certificate Code:{' '}
                <span className="font-mono text-[#385343]">{certificate.certificateCode}</span>
                {'  |  '}
                Issued: {new Date(certificate.issuedAt).toUTCString()}
              </p>

              <div className="max-w-3xl mx-auto p-4 rounded-xl bg-[#EBF1EC] text-[11px] sm:text-xs text-[#385343] leading-relaxed flex items-start gap-2 text-left sm:text-center">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#385343] sm:hidden" />
                <p className="w-full">{certificate.scopeDisclaimer}</p>
              </div>

              <div className="pt-2 flex justify-center">
                <CertificateQrCode code={certificate.certificateCode} size={108} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (publicView) {
    return <div className="min-h-screen bg-[#F4F6F3] px-4 py-8 sm:py-12">{content}</div>;
  }

  return content;
};
