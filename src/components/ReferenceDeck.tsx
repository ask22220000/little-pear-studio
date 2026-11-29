import React, { useRef } from 'react';
import {
  ImagePlus,
  MapPin,
  Shirt,
  ShieldCheck,
  User,
  Watch,
  X,
} from 'lucide-react';
import { LittlePearLogo } from './LittlePearLogo';
import { Language, ReferenceItem, ReferenceRole } from '../types';

interface ReferenceDeckProps {
  references: ReferenceItem[];
  onChange: (refs: ReferenceItem[]) => void;
  lang: Language;
}

const MAX_REFS = 5;

const PearElementIcon: React.FC<{ className?: string }> = ({ className }) => (
  <LittlePearLogo size={14} className={className} />
);

const ROLE_OPTIONS: Array<{
  id: ReferenceRole;
  labelAr: string;
  labelEn: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'person', labelAr: 'شخص / ملامح', labelEn: 'Person / Face', Icon: User },
  { id: 'place', labelAr: 'مكان / خلفية', labelEn: 'Location', Icon: MapPin },
  { id: 'clothing', labelAr: 'ملابس', labelEn: 'Outfit', Icon: Shirt },
  { id: 'accessory', labelAr: 'إكسسوار', labelEn: 'Accessory', Icon: Watch },
  { id: 'element', labelAr: 'عنصر آخر', labelEn: 'Element', Icon: PearElementIcon },
];

async function normalizeReferenceFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const maxSide = 768;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const ReferenceDeck: React.FC<ReferenceDeckProps> = ({
  references,
  onChange,
  lang,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const isAr = lang === 'ar';

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || references.length >= MAX_REFS) return;
    const remaining = MAX_REFS - references.length;
    const files = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remaining);

    if (files.length === 0) return;

    const loaded = await Promise.all(
      files.map(async (file, idx) => {
        const dataUrl = await normalizeReferenceFile(file);
        const defaultRole: ReferenceRole =
          references.length === 0 && idx === 0 ? 'person' : 'element';
        return {
          id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          role: defaultRole,
          name: file.name,
        } satisfies ReferenceItem;
      })
    );

    onChange([...references, ...loaded]);
  };

  const updateRole = (id: string, role: ReferenceRole) => {
    onChange(references.map((r) => (r.id === id ? { ...r, role } : r)));
  };

  const removeRef = (id: string) => {
    onChange(references.filter((r) => r.id !== id));
  };

  const hasPerson = references.some((r) => r.role === 'person');

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#00E5FF]/20 bg-black/45 p-3.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#E2E8F0]">
            {isAr ? 'الصور المرجعية الذكية' : 'Smart Reference Images'}
          </span>
          <span className="rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7DD3FC]">
            {references.length} / {MAX_REFS}
          </span>
        </div>

        {references.length < MAX_REFS && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#BAE6FD] transition hover:bg-[#00E5FF]/20"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>{isAr ? 'إضافة مرجع' : 'Add Reference'}</span>
          </button>
        )}
      </div>

      {references.length === 0 ? (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          className="cursor-pointer rounded-xl border border-dashed border-[#38BDF8]/25 bg-black/30 px-3 py-3 text-center transition hover:border-[#00E5FF]/55 hover:bg-[#00E5FF]/5"
        >
          <p className="text-[11px] text-[#CBD5E1]">
            {isAr
              ? 'ارفع حتى 5 صور مرجعية (أشخاص بملامحهم، أماكن، ملابس، إكسسوارات، أو عناصر)'
              : 'Upload up to 5 reference images (people, places, outfits, accessories, or elements)'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {references.map((item, idx) => (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-xl border border-[#38BDF8]/25 bg-[#090D16] p-1.5"
              >
                <div className="relative aspect-square overflow-hidden rounded-lg bg-black">
                  <img
                    src={item.dataUrl}
                    alt={`Reference ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded-md border border-[#00E5FF]/45 bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#7DD3FC]">
                    #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeRef(item.id)}
                    aria-label="Remove reference"
                    className="absolute top-1.5 right-1.5 rounded-full border border-white/20 bg-black/80 p-1 text-slate-300 transition hover:border-rose-400 hover:text-rose-300"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                <select
                  value={item.role}
                  onChange={(e) => updateRole(item.id, e.target.value as ReferenceRole)}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/60 px-2 py-1 text-[10px] font-medium text-[#E2E8F0] outline-none focus:border-[#00E5FF]/60"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#090D16]">
                      {isAr ? opt.labelAr : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-[#7DD3FC]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
            <span>
              {hasPerson
                ? isAr
                  ? 'حماية الملامح والسمات الشخصية مفعّلة تلقائياً (أشر في الوصف إلى #1، #2...)'
                  : 'Facial & identity preservation active (refer to #1, #2... in prompt)'
                : isAr
                  ? 'يمكنك الإشارة في الوصف إلى رقم كل صورة (#1، #2...) لتوجيه الدمج بدقة'
                  : 'Refer to reference numbers (#1, #2...) in your prompt for exact placement'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
