import React, { useState, useEffect } from 'react';
import { sanitizeExternalUrl } from '../utils/scoring';

interface MadrasahLogoProps {
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const MadrasahLogo: React.FC<MadrasahLogoProps> = ({
  logoUrl,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const safeLogoUrl = sanitizeExternalUrl(logoUrl);

  useEffect(() => {
    setImgError(false);
  }, [safeLogoUrl]);

  const dim =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-20 h-20' : 'w-11 h-11';

  if (safeLogoUrl && !imgError) {
    return (
      <img
        src={safeLogoUrl}
        alt="Logo Resmi MA Mafatihul Huda Cipari, Cilacap"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dim} rounded-lg object-contain bg-white p-0.5 border border-amber-500/40 shrink-0 ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${dim} shrink-0 ${className}`}
      aria-label="Lambang MA Mafatihul Huda Cipari, Cilacap"
      role="img"
    >
      <defs>
        <linearGradient id="mhEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#047857" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id="mhGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E5C158" />
          <stop offset="100%" stopColor="#B58931" />
        </linearGradient>
      </defs>
      {/* Outer Octagonal Islamic Star (Rub el Hizb) */}
      <rect
        x="16"
        y="16"
        width="68"
        height="68"
        rx="4"
        fill="url(#mhEmerald)"
        stroke="url(#mhGold)"
        strokeWidth="3"
      />
      <rect
        x="16"
        y="16"
        width="68"
        height="68"
        rx="4"
        transform="rotate(45 50 50)"
        fill="url(#mhEmerald)"
        stroke="url(#mhGold)"
        strokeWidth="3"
      />
      {/* Inner Medallion */}
      <circle
        cx="50"
        cy="50"
        r="31"
        fill="#064E3B"
        stroke="url(#mhGold)"
        strokeWidth="2"
      />
      {/* Crescent & Star */}
      <path
        d="M52 27 A7 7 0 1 0 52 40 A5.5 5.5 0 1 1 52 27 Z"
        fill="url(#mhGold)"
      />
      <polygon
        points="57,30 58.2,32.8 61,33.1 58.8,34.9 59.5,37.7 57,36.2 54.5,37.7 55.2,34.9 53,33.1 55.8,32.8"
        fill="url(#mhGold)"
      />
      {/* Open Book Motif */}
      <path
        d="M29 52 Q39.5 47 50 53 Q60.5 47 71 52 L71 67 Q60.5 62 50 68 Q39.5 62 29 67 Z"
        fill="#FAF9F5"
        stroke="url(#mhGold)"
        strokeWidth="1.8"
      />
      <line
        x1="50"
        y1="53"
        x2="50"
        y2="68"
        stroke="#047857"
        strokeWidth="1.6"
      />
      <line x1="34" y1="57" x2="46" y2="58.5" stroke="#047857" strokeWidth="1.2" opacity="0.65" />
      <line x1="34" y1="61" x2="46" y2="62.5" stroke="#047857" strokeWidth="1.2" opacity="0.65" />
      <line x1="54" y1="58.5" x2="66" y2="57" stroke="#047857" strokeWidth="1.2" opacity="0.65" />
      <line x1="54" y1="62.5" x2="66" y2="61" stroke="#047857" strokeWidth="1.2" opacity="0.65" />
    </svg>
  );
};

export const IslamicDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-500/40 to-amber-500/60" />
    <svg viewBox="0 0 24 24" className="w-4 h-4 text-amber-600 dark:text-amber-400">
      <rect x="5" y="5" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        transform="rotate(45 12 12)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
    <div className="h-px flex-1 bg-gradient-to-l from-transparent via-amber-500/40 to-amber-500/60" />
  </div>
);
