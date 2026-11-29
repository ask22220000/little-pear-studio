import React, { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, ImagePlus, RotateCcw } from 'lucide-react';
import { LittlePearLogo } from './LittlePearLogo';
import { EditSubMode, Language } from '../types';

interface MaskCanvasEditorProps {
  sourceImage: string | null;
  onSourceImageChange: (dataUrl: string | null) => void;
  onPreparedImageChange: (dataUrl: string | null) => void;
  onMaskChange: (maskDataUrl: string | null) => void;
  onHighlightChange?: (highlightDataUrl: string | null) => void;
  editType: EditSubMode;
  targetWidth: number;
  targetHeight: number;
  lang: Language;
}

export const MaskCanvasEditor: React.FC<MaskCanvasEditorProps> = ({
  sourceImage,
  onSourceImageChange,
  onPreparedImageChange,
  onMaskChange,
  onHighlightChange,
  editType,
  targetWidth,
  targetHeight,
  lang,
}) => {
  const imageCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [brushSize, setBrushSize] = useState(28);
  const [isErasing, setIsErasing] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasMaskStrokes, setHasMaskStrokes] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Keep internal canvas crisp & responsive (max 768px on longest side) while preserving exact aspect ratio
  const maxCanvasSide = 768;
  const scaleFactor = Math.min(1, maxCanvasSide / Math.max(targetWidth, targetHeight));
  const canvasWidth = Math.max(256, Math.round(targetWidth * scaleFactor));
  const canvasHeight = Math.max(256, Math.round(targetHeight * scaleFactor));

  // Redraw source image at the selected output aspect ratio (cover-fit) and reset mask
  useEffect(() => {
    const imgCanvas = imageCanvasRef.current;
    const mskCanvas = maskCanvasRef.current;
    if (!imgCanvas || !mskCanvas) return;

    const ctx = imgCanvas.getContext('2d');
    const mCtx = mskCanvas.getContext('2d');
    if (!ctx || !mCtx) return;

    if (!sourceImage) {
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      mCtx.clearRect(0, 0, canvasWidth, canvasHeight);
      setHasMaskStrokes(false);
      onMaskChange(null);
      onPreparedImageChange(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      const scale = Math.max(canvasWidth / img.width, canvasHeight / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (canvasWidth - drawW) / 2;
      const dy = (canvasHeight - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);

      onPreparedImageChange(imgCanvas.toDataURL('image/png'));

      mCtx.clearRect(0, 0, canvasWidth, canvasHeight);
      setHasMaskStrokes(false);
      onMaskChange(null);
      onHighlightChange?.(null);
    };
    img.src = sourceImage;
  }, [sourceImage, canvasWidth, canvasHeight]);

  const exportMaskDataUrl = () => {
    const imgCanvas = imageCanvasRef.current;
    const mskCanvas = maskCanvasRef.current;
    if (!mskCanvas) return;

    const offscreen = document.createElement('canvas');
    offscreen.width = canvasWidth;
    offscreen.height = canvasHeight;
    const oCtx = offscreen.getContext('2d');
    const mCtx = mskCanvas.getContext('2d');
    if (!oCtx || !mCtx) return;

    oCtx.fillStyle = '#000000';
    oCtx.fillRect(0, 0, canvasWidth, canvasHeight);

    const srcData = mCtx.getImageData(0, 0, canvasWidth, canvasHeight);
    const dstData = oCtx.getImageData(0, 0, canvasWidth, canvasHeight);
    let anyPainted = false;

    for (let i = 0; i < srcData.data.length; i += 4) {
      const alpha = srcData.data[i + 3];
      if (alpha > 15) {
        anyPainted = true;
        dstData.data[i] = 255;
        dstData.data[i + 1] = 255;
        dstData.data[i + 2] = 255;
        dstData.data[i + 3] = 255;
      }
    }
    oCtx.putImageData(dstData, 0, 0);
    setHasMaskStrokes(anyPainted);
    onMaskChange(anyPainted ? offscreen.toDataURL('image/png') : null);

    // Also export highlighted composite (original photo + painted overlay) for Vision & FLUX.2 guidance
    if (anyPainted && imgCanvas) {
      const hiCanvas = document.createElement('canvas');
      hiCanvas.width = canvasWidth;
      hiCanvas.height = canvasHeight;
      const hCtx = hiCanvas.getContext('2d');
      if (hCtx) {
        hCtx.drawImage(imgCanvas, 0, 0);
        hCtx.drawImage(mskCanvas, 0, 0);
        onHighlightChange?.(hiCanvas.toDataURL('image/png'));
      }
    } else {
      onHighlightChange?.(null);
    }
  };

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasWidth,
      y: ((e.clientY - rect.top) / rect.height) * canvasHeight,
    };
  };

  const drawStroke = (x: number, y: number, isStart = false) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;

    if (isErasing) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else if (editType === 'erase') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
      ctx.fillStyle = 'rgba(244, 63, 94, 0.65)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      ctx.fillStyle = 'rgba(0, 229, 255, 0.72)';
    }

    if (isStart) {
      ctx.beginPath();
      ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
    ctx.restore();
  };

  const isPaintable = editType === 'brush' || editType === 'erase';

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPaintable || !sourceImage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    const { x, y } = getPointerPos(e);
    drawStroke(x, y, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isPaintable || !sourceImage) return;
    const { x, y } = getPointerPos(e);
    drawStroke(x, y, false);
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    exportMaskDataUrl();
  };

  const clearMask = () => {
    const mskCanvas = maskCanvasRef.current;
    if (!mskCanvas) return;
    const ctx = mskCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    setHasMaskStrokes(false);
    onMaskChange(null);
    onHighlightChange?.(null);
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSourceImageChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
        }}
      />

      {!sourceImage ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`group flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-7 text-center transition-all duration-300 ${
            isDraggingOver
              ? 'scale-[1.01] border-[#00E5FF] bg-[#00E5FF]/10'
              : 'border-[#38BDF8]/30 bg-black/35 hover:border-[#00E5FF]/60 hover:bg-[#00E5FF]/5'
          }`}
        >
          <div className="mb-3 flex h-13 w-13 items-center justify-center rounded-2xl border border-[#38BDF8]/35 bg-gradient-to-br from-[#00E5FF]/20 to-transparent text-[#7DD3FC] transition-transform duration-300 group-hover:scale-110">
            <ImagePlus className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-[#F1F5F9]">
            {lang === 'ar'
              ? 'اسحب صورة هنا أو اضغط للرفع'
              : 'Drop an image here or click to upload'}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {lang === 'ar'
              ? 'أو أرسل أي صورة مولّدة مباشرة إلى استوديو التعديل'
              : 'Or send any generated artwork directly into the Edit Studio'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {isPaintable && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#38BDF8]/25 bg-black/45 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsErasing(false)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    !isErasing
                      ? editType === 'erase'
                        ? 'bg-rose-500 text-white shadow-md'
                        : 'bg-[#00E5FF] text-slate-950 shadow-md'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  <Brush className="h-3.5 w-3.5" />
                  <span>
                    {editType === 'erase'
                      ? lang === 'ar'
                        ? 'تحديد للحذف'
                        : 'Mark to Remove'
                      : lang === 'ar'
                        ? 'تحديد بالفرشاة'
                        : 'Paint Mask'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsErasing(true)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    isErasing
                      ? 'bg-[#00E5FF] text-slate-950 shadow-md'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>{lang === 'ar' ? 'ممحاة' : 'Erase'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-[11px] text-[#94A3B8]">
                  {lang === 'ar' ? 'الحجم' : 'Size'}: {brushSize}px
                </span>
                <input
                  type="range"
                  min={8}
                  max={72}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="neon-slider w-20"
                />
                {hasMaskStrokes && (
                  <button
                    type="button"
                    onClick={clearMask}
                    title={lang === 'ar' ? 'مسح القناع' : 'Clear mask'}
                    className="rounded-lg border border-white/10 p-1.5 text-[#94A3B8] hover:border-[#00E5FF]/45 hover:text-[#7DD3FC]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            style={{ aspectRatio: `${targetWidth} / ${targetHeight}` }}
            className="relative mx-auto max-h-[320px] w-auto max-w-full overflow-hidden rounded-2xl border border-[#38BDF8]/35 bg-black/70 shadow-2xl"
          >
            <canvas
              ref={imageCanvasRef}
              width={canvasWidth}
              height={canvasHeight}
              className="h-full w-full object-cover"
            />
            <canvas
              ref={maskCanvasRef}
              width={canvasWidth}
              height={canvasHeight}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`absolute inset-0 h-full w-full touch-none ${
                isPaintable ? 'cursor-crosshair' : 'pointer-events-none'
              }`}
            />

            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2 text-[11px] text-[#7DD3FC]">
              <span className="flex items-center gap-1.5">
                <LittlePearLogo size={14} />
                {editType === 'erase'
                  ? hasMaskStrokes
                    ? lang === 'ar'
                      ? 'تم تحديد العنصر للحذف — اضغط تنفيذ'
                      : 'Object marked for removal'
                    : lang === 'ar'
                      ? 'لوّن بالفرشاة فوق العنصر المراد حذفه'
                      : 'Brush over the object you want to erase'
                  : editType === 'brush'
                    ? hasMaskStrokes
                      ? lang === 'ar'
                        ? 'تم تحديد منطقة التعديل بالفرشاة'
                        : 'Mask region painted'
                      : lang === 'ar'
                        ? 'ارسم بالفرشاة فوق الجزء المراد تغييره'
                        : 'Paint over the area you want to replace'
                    : (
                        <span dir="ltr">{targetWidth} × {targetHeight}</span>
                      )}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[#7DD3FC] underline-offset-4 hover:underline"
            >
              {lang === 'ar' ? 'تغيير الصورة' : 'Replace image'}
            </button>
            <button
              type="button"
              onClick={() => onSourceImageChange(null)}
              className="text-[#94A3B8] hover:text-rose-400"
            >
              {lang === 'ar' ? 'إزالة' : 'Remove'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
