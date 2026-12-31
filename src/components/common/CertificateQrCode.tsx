import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

const DEFAULT_PUBLIC_APP_URL = 'https://sip-opal.vercel.app';

export function buildCertificateVerifyUrl(certificateCode: string): string {
  const envBase = (import.meta.env?.VITE_PUBLIC_APP_URL as string | undefined)?.trim().replace(/\/+$/, '');
  let origin = envBase || DEFAULT_PUBLIC_APP_URL;
  if (!envBase && typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1' && host !== '0.0.0.0') {
      origin = window.location.origin;
    }
  }
  return `${origin}/?verify=${encodeURIComponent(certificateCode.trim().toUpperCase())}`;
}

export async function generateCertificateQrDataUrl(certificateCode: string): Promise<string> {
  const url = buildCertificateVerifyUrl(certificateCode);
  return QRCode.toDataURL(url, {
    width: 240,
    margin: 1,
    color: { dark: '#18201B', light: '#FFFFFF' },
    errorCorrectionLevel: 'M'
  });
}

interface CertificateQrCodeProps {
  code: string;
  size?: number;
}

export const CertificateQrCode: React.FC<CertificateQrCodeProps> = ({ code, size = 104 }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateCertificateQrDataUrl(code)
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg border border-[#DCE4DD] bg-white animate-pulse shrink-0"
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <img
        src={dataUrl}
        alt={`QR code to verify certificate ${code}`}
        width={size}
        height={size}
        className="rounded-lg border border-[#DCE4DD] bg-white p-1"
      />
      <span className="text-[10px] font-medium text-[#5B6860] tracking-wide">
        Scan to verify
      </span>
    </div>
  );
};
