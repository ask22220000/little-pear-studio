import React from 'react';

interface LittlePearLogoProps {
  className?: string;
  size?: number;
}

export const LittlePearLogo: React.FC<LittlePearLogoProps> = ({
  className = '',
  size = 48,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Little Pear Logo"
    >
      <defs>
        <linearGradient id="pearNeonGrad" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F7FF" />
          <stop offset="38%" stopColor="#00E5FF" />
          <stop offset="72%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="pearObsidianBg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#131C2E" />
          <stop offset="60%" stopColor="#080D18" />
          <stop offset="100%" stopColor="#04060B" />
        </linearGradient>
        <radialGradient id="pearInnerGlow" cx="50%" cy="56%" r="44%">
          <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#00E5FF" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Sleek Rounded Squircle Crest */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="18"
        fill="url(#pearObsidianBg)"
        stroke="url(#pearNeonGrad)"
        strokeWidth="1.7"
      />

      {/* Ambient Inner Core Glow */}
      <circle cx="32" cy="36" r="21" fill="url(#pearInnerGlow)" />

      {/* Geometric Stem */}
      <path
        d="M32 16.5C32 13.4 33.4 10.9 35.6 9.5"
        stroke="url(#pearNeonGrad)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Neon Leaf Prism */}
      <path
        d="M35.5 13.5C39.2 10.6 43.4 11.2 44.5 14.2C41.4 16.4 37.8 16.2 35.5 13.5Z"
        fill="#00E5FF"
        fillOpacity="0.24"
        stroke="url(#pearNeonGrad)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* Sculptural Faceted Little Pear Silhouette */}
      <path
        d="M32 17.5C27.2 17.5 24.8 21.4 24.4 25.4C24.1 28.6 22.1 30.8 20.5 33.6C18.3 37.4 18.8 43.2 22.2 46.8C24.8 49.6 28.2 51 32 51C35.8 51 39.2 49.6 41.8 46.8C45.2 43.2 45.7 37.4 43.5 33.6C41.9 30.8 39.9 28.6 39.6 25.4C39.2 21.4 36.8 17.5 32 17.5Z"
        fill="#00E5FF"
        fillOpacity="0.1"
        stroke="url(#pearNeonGrad)"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Inner Facet Highlight + Spark */}
      <path
        d="M25.2 38.5C25.2 42.3 27.6 45.4 31.2 46.2"
        stroke="#BAE6FD"
        strokeOpacity="0.7"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="34.5" r="2.1" fill="#E0F7FF" />
    </svg>
  );
};

export const BouncingPearLoader: React.FC<{ size?: number }> = ({ size = 76 }) => {
  return (
    <div className="relative flex flex-col items-center justify-end" style={{ height: size + 28 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="animate-pear-hop drop-shadow-[0_0_24px_rgba(0,229,255,0.65)]"
        aria-label="Bouncing Little Pear Loader"
      >
        <defs>
          <linearGradient id="hopPearStroke" x1="16" y1="8" x2="48" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F7FF" />
            <stop offset="45%" stopColor="#00E5FF" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
          <radialGradient id="hopPearFill" cx="46%" cy="58%" r="48%">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#00E5FF" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#082F49" stopOpacity="0.65" />
          </radialGradient>
        </defs>

        {/* Stem */}
        <path
          d="M32 14.5C32 11 33.8 8.2 36.4 6.8"
          stroke="url(#hopPearStroke)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Neon Leaf */}
        <path
          d="M35.8 11.4C40.2 8 45.2 8.8 46.4 12.2C42.8 14.8 38.6 14.6 35.8 11.4Z"
          fill="#00E5FF"
          fillOpacity="0.32"
          stroke="url(#hopPearStroke)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* Cute Sculpted Little Pear Body */}
        <path
          d="M32 15.5C26.4 15.5 23.6 20.2 23.1 24.8C22.7 28.6 20.3 31.2 18.4 34.5C15.8 39.1 16.4 46.1 20.4 50.3C23.5 53.6 27.5 55.2 32 55.2C36.5 55.2 40.5 53.6 43.6 50.3C47.6 46.1 48.2 39.1 45.6 34.5C43.7 31.2 41.3 28.6 40.9 24.8C40.4 20.2 37.6 15.5 32 15.5Z"
          fill="url(#hopPearFill)"
          stroke="url(#hopPearStroke)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Cute Gloss Highlight & Eyes */}
        <path
          d="M23.5 40.5C23.5 44.8 26.2 48.4 30.2 49.4"
          stroke="#E0F7FF"
          strokeOpacity="0.75"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="28.2" cy="36.2" r="1.8" fill="#E0F7FF" />
        <circle cx="35.8" cy="36.2" r="1.8" fill="#E0F7FF" />
        <path
          d="M29.8 40.2C31.1 41.6 32.9 41.6 34.2 40.2"
          stroke="#E0F7FF"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>

      {/* Neon Cyan Floor Shadow */}
      <div className="animate-pear-shadow mt-1 h-2.5 w-12 rounded-full bg-[#00E5FF]/45 blur-[4px]" />
    </div>
  );
};
