import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { DimensionOption, Language } from '../types';

interface ResolutionDropdownProps {
  options: DimensionOption[];
  selectedId: string;
  onChange: (id: string) => void;
  lang: Language;
}

export const ResolutionDropdown: React.FC<ResolutionDropdownProps> = ({
  options,
  selectedId,
  onChange,
  lang,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isAr = lang === 'ar';

  const selected = options.find((o) => o.id === selectedId) || options[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const renderRatioIcon = (opt: DimensionOption, isActive: boolean) => {
    const w = opt.width >= opt.height ? 18 : Math.round((opt.width / opt.height) * 18);
    const h = opt.height >= opt.width ? 18 : Math.round((opt.height / opt.width) * 18);
    return (
      <span
        style={{ width: w, height: h }}
        className={`shrink-0 rounded-[3px] border ${
          isActive ? 'border-[#00E5FF] bg-[#00E5FF]/25' : 'border-white/30 bg-white/5'
        }`}
      />
    );
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-[#CBD5E1]">
          {isAr ? 'دقة ومقاس الصورة' : 'Resolution & Aspect Ratio'}
        </label>
        <span dir="ltr" className="font-mono text-[11px] text-[#7DD3FC]">
          {selected.width} × {selected.height}
        </span>
      </div>

      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-start transition-all duration-300 ${
          open
            ? 'border-[#00E5FF] bg-[#00E5FF]/10 shadow-[0_0_24px_rgba(0,229,255,0.18)]'
            : 'border-white/15 bg-black/50 hover:border-[#38BDF8]/50'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#00E5FF]/30 bg-[#090D16]">
            {renderRatioIcon(selected, true)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#F1F5F9]">
                {isAr ? selected.labelAr : selected.labelEn}
              </span>
              <span
                dir="ltr"
                className="rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7DD3FC]"
              >
                {selected.ratioLabel}
              </span>
            </div>
            <div dir="ltr" className="text-start font-mono text-[10px] text-[#94A3B8]">
              {selected.width} × {selected.height} px
            </div>
          </div>
        </div>

        <ChevronDown
          className={`h-4 w-4 text-[#7DD3FC] transition-transform duration-300 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Floating Dropdown Panel */}
      {open && (
        <div className="luxury-glass-elevated absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl p-1.5 shadow-2xl">
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {options.map((opt) => {
              const active = opt.id === selectedId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-start transition ${
                    active
                      ? 'border border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#E0F7FF]'
                      : 'border border-transparent text-[#CBD5E1] hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-6 w-6 items-center justify-center">
                      {renderRatioIcon(opt, active)}
                    </div>
                    <div>
                      <div className="text-xs font-semibold">
                        {isAr ? opt.labelAr : opt.labelEn}
                      </div>
                      <div dir="ltr" className="text-start font-mono text-[10px] text-[#94A3B8]">
                        {opt.width} × {opt.height}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      dir="ltr"
                      className="rounded-md border border-white/10 bg-black/45 px-1.5 py-0.5 font-mono text-[10px] text-[#7DD3FC]"
                    >
                      {opt.ratioLabel}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[#00E5FF]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
