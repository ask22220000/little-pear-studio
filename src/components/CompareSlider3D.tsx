import React, { useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { Language } from '../types';

interface CompareSlider3DProps {
  beforeUrl: string;
  afterUrl: string;
  width?: number;
  height?: number;
  lang: Language;
}

export const CompareSlider3D: React.FC<CompareSlider3DProps> = ({
  beforeUrl,
  afterUrl,
  width = 512,
  height = 512,
  lang,
}) => {
  const [position, setPosition] = useState(50);

  return (
    <div
      style={{ aspectRatio: `${width} / ${height}` }}
      className="relative mx-auto h-full max-h-full w-auto max-w-full overflow-hidden rounded-2xl border border-[#00E5FF]/35 bg-black select-none"
    >
      <img
        src={afterUrl}
        alt="After"
        className="h-full w-full object-cover"
        draggable={false}
      />

      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={beforeUrl}
          alt="Before"
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>

      {/* Divider Line */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-gradient-to-b from-transparent via-[#7DD3FC] to-transparent shadow-[0_0_15px_rgba(0,229,255,0.9)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#00E5FF] bg-[#060912]/90 text-[#7DD3FC] shadow-xl">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>

      {/* Labels */}
      <span className="pointer-events-none absolute top-3 left-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#F1F5F9] backdrop-blur-md">
        {lang === 'ar' ? 'الأصل' : 'BEFORE'}
      </span>
      <span className="pointer-events-none absolute top-3 right-3 rounded-full border border-[#00E5FF]/45 bg-black/75 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#7DD3FC] backdrop-blur-md">
        {lang === 'ar' ? 'بعد التعديل' : 'AFTER'}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Compare before and after"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
};
