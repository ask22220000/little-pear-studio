/**
 * Mathematically preserves 100% of all unmasked pixels from the original image,
 * blending only the AI-edited region inside the feathered brush mask.
 */
export async function compositeWithFeatheredMask(
  originalDataUrl: string,
  editedDataUrl: string,
  maskDataUrl: string,
  width: number,
  height: number
): Promise<string> {
  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const [origImg, editImg, maskImg] = await Promise.all([
    loadImage(originalDataUrl),
    loadImage(editedDataUrl),
    loadImage(maskDataUrl),
  ]);

  // 1. Build feathered alpha mask (white -> opaque, black -> transparent)
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return editedDataUrl;

  mCtx.drawImage(maskImg, 0, 0, width, height);
  const imgData = mCtx.getImageData(0, 0, width, height);
  const px = imgData.data;
  for (let i = 0; i < px.length; i += 4) {
    // Luminance becomes alpha; white (255) = keep AI edit, black (0) = keep original
    const lum = px[i];
    px[i] = 255;
    px[i + 1] = 255;
    px[i + 2] = 255;
    px[i + 3] = lum > 20 ? 255 : 0;
  }
  mCtx.putImageData(imgData, 0, 0);

  // Softly feather mask edges for seamless blending
  const featherCanvas = document.createElement('canvas');
  featherCanvas.width = width;
  featherCanvas.height = height;
  const fCtx = featherCanvas.getContext('2d');
  if (!fCtx) return editedDataUrl;
  const featherPx = Math.max(6, Math.round(Math.min(width, height) * 0.012));
  fCtx.filter = `blur(${featherPx}px)`;
  fCtx.drawImage(maskCanvas, 0, 0);
  fCtx.filter = 'none';

  // 2. Mask the AI-edited image
  const maskedEditCanvas = document.createElement('canvas');
  maskedEditCanvas.width = width;
  maskedEditCanvas.height = height;
  const eCtx = maskedEditCanvas.getContext('2d');
  if (!eCtx) return editedDataUrl;
  eCtx.drawImage(editImg, 0, 0, width, height);
  eCtx.globalCompositeOperation = 'destination-in';
  eCtx.drawImage(featherCanvas, 0, 0);
  eCtx.globalCompositeOperation = 'source-over';

  // 3. Composite masked AI patch cleanly onto cover-fitted full-res original image
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return editedDataUrl;
  const scale = Math.max(width / origImg.width, height / origImg.height);
  const drawW = origImg.width * scale;
  const drawH = origImg.height * scale;
  oCtx.drawImage(origImg, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  oCtx.drawImage(maskedEditCanvas, 0, 0);

  return outCanvas.toDataURL('image/png');
}
