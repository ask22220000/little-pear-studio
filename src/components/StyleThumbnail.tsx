import React from 'react';

interface StyleThumbnailProps {
  presetId: string;
}

export const StyleThumbnail: React.FC<StyleThumbnailProps> = ({ presetId }) => {
  switch (presetId) {
    case 'neon-cyber-luxury':
      return (
        <svg viewBox="0 0 120 76" className="h-full w-full object-cover" aria-hidden="true">
          <defs>
            <radialGradient id="stNeonBg" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#083344" />
              <stop offset="100%" stopColor="#03060C" />
            </radialGradient>
            <linearGradient id="stNeonRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F7FF" />
              <stop offset="50%" stopColor="#00E5FF" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect width="120" height="76" fill="url(#stNeonBg)" />
          <polygon points="60,12 88,38 60,64 32,38" fill="#070B14" stroke="url(#stNeonRim)" strokeWidth="2.2" />
          <polygon points="60,21 77,38 60,55 43,38" fill="#00E5FF" fillOpacity="0.16" stroke="#7DD3FC" strokeWidth="1" />
          <line x1="12" y1="64" x2="108" y2="64" stroke="#00E5FF" strokeOpacity="0.45" strokeWidth="1" />
        </svg>
      );

    case 'haute-horology':
      return (
        <svg viewBox="0 0 120 76" className="h-full w-full object-cover" aria-hidden="true">
          <defs>
            <radialGradient id="stCrystalBg" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#050811" />
            </radialGradient>
          </defs>
          <rect width="120" height="76" fill="url(#stCrystalBg)" />
          <circle cx="60" cy="38" r="24" fill="#090F1E" stroke="#93C5FD" strokeWidth="1.8" />
          <circle cx="60" cy="38" r="18" fill="none" stroke="#E0F2FE" strokeOpacity="0.55" strokeDasharray="3 3" strokeWidth="1.2" />
          <polygon points="60,22 69,38 60,54 51,38" fill="#60A5FA" fillOpacity="0.28" stroke="#E0F2FE" strokeWidth="1.2" />
          <circle cx="60" cy="38" r="2.5" fill="#FFFFFF" />
        </svg>
      );

    case 'neo-arabesque':
      return (
        <svg viewBox="0 0 120 76" className="h-full w-full object-cover" aria-hidden="true">
          <defs>
            <linearGradient id="stArchSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0C1B33" />
              <stop offset="100%" stopColor="#070B14" />
            </linearGradient>
          </defs>
          <rect width="120" height="76" fill="url(#stArchSky)" />
          <path d="M22 68 V34 C22 18 42 14 42 34 V68" fill="#0F1D36" stroke="#38BDF8" strokeWidth="1.4" />
          <path d="M48 68 V28 C48 11 72 11 72 28 V68" fill="#0A2847" stroke="#00E5FF" strokeWidth="1.8" />
          <path d="M78 68 V34 C78 18 98 14 98 34 V68" fill="#0F1D36" stroke="#38BDF8" strokeWidth="1.4" />
          <rect x="14" y="66" width="92" height="4" fill="#38BDF8" fillOpacity="0.25" />
        </svg>
      );

    case 'silk-noir':
      return (
        <svg viewBox="0 0 120 76" className="h-full w-full object-cover" aria-hidden="true">
          <rect width="120" height="76" fill="#05070E" />
          <path d="M-8 56 C24 22, 54 68, 86 30 C102 12, 114 22, 128 16" fill="none" stroke="#2563EB" strokeWidth="9" strokeOpacity="0.45" />
          <path d="M-8 48 C26 16, 56 62, 88 24 C104 8, 116 18, 128 12" fill="none" stroke="#00E5FF" strokeWidth="3.5" strokeOpacity="0.85" />
          <path d="M-4 64 C32 32, 62 72, 98 38 C110 26, 120 34, 128 28" fill="none" stroke="#BAE6FD" strokeWidth="1.5" strokeOpacity="0.7" />
        </svg>
      );

    case 'emerald-velvet':
      return (
        <svg viewBox="0 0 120 76" className="h-full w-full object-cover" aria-hidden="true">
          <defs>
            <radialGradient id="stVelvet" cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#164E63" />
              <stop offset="55%" stopColor="#082F49" />
              <stop offset="100%" stopColor="#030712" />
            </radialGradient>
          </defs>
          <rect width="120" height="76" fill="url(#stVelvet)" />
          <circle cx="38" cy="28" r="14" fill="#22D3EE" fillOpacity="0.16" />
          <circle cx="78" cy="46" r="18" fill="#0EA5E9" fillOpacity="0.14" />
          <circle cx="62" cy="24" r="7" fill="#A5F3FC" fillOpacity="0.22" />
          <path d="M18 58 Q60 30 102 58" fill="none" stroke="#67E8F9" strokeOpacity="0.5" strokeWidth="1.4" />
        </svg>
      );

    default:
      // Strict Fidelity (clean natural DSLR viewfinder)
      return (
        <svg viewBox="0 0 120 76" className="h-full w-full object-cover" aria-hidden="true">
          <defs>
            <linearGradient id="stNatSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E3A5F" />
              <stop offset="65%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#090D16" />
            </linearGradient>
          </defs>
          <rect width="120" height="76" fill="url(#stNatSky)" />
          <circle cx="86" cy="22" r="8" fill="#E0F2FE" fillOpacity="0.85" />
          <path d="M0 54 L34 34 L62 50 L88 36 L120 52 V76 H0 Z" fill="#0B1324" />
          <path d="M16 14 H26 M16 14 V24 M104 14 H94 M104 14 V24 M16 62 H26 M16 62 V52 M104 62 H94 M104 62 V52" stroke="#00E5FF" strokeOpacity="0.7" strokeWidth="1.4" />
        </svg>
      );
  }
};
