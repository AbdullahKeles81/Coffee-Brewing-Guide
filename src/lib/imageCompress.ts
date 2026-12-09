/**
 * Compresses an uploaded image file or oversized data URL in the browser via `<canvas>`
 * so photos stay comfortably within D1 sync limits and `localStorage` quotas.
 */
export const MAX_CLOUD_PHOTO_DATA_URL_LENGTH = 140_000;

export interface ImageCompressOptions {
  maxEdge?: number;
  quality?: number;
  maxDataUrlLength?: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        resolve(ev.target.result);
      } else {
        reject(new Error('Failed to read image file'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function decodeImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image decode failed'));
    el.src = src;
  });
}

function renderImageToBoundedDataUrl(
  img: HTMLImageElement,
  maxEdge: number,
  quality: number,
  maxDataUrlLength: number
): string | null {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return null;

  const passes: Array<[number, number]> = [
    [maxEdge, quality],
    [maxEdge, Math.min(quality, 0.58)],
    [Math.min(maxEdge, 360), 0.52],
    [Math.min(maxEdge, 280), 0.45],
    [Math.min(maxEdge, 220), 0.4],
  ];

  let smallestCandidate: string | null = null;

  for (const [passEdge, passQuality] of passes) {
    const scale = Math.min(1, passEdge / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressed = canvas.toDataURL('image/jpeg', passQuality);
    if (!compressed || !compressed.startsWith('data:image/')) continue;

    if (!smallestCandidate || compressed.length < smallestCandidate.length) {
      smallestCandidate = compressed;
    }
    if (compressed.length <= maxDataUrlLength) {
      return compressed;
    }
  }

  return smallestCandidate && smallestCandidate.length <= maxDataUrlLength
    ? smallestCandidate
    : null;
}

export async function compressImageFileToDataUrl(
  file: File,
  options: ImageCompressOptions = {}
): Promise<string> {
  const maxEdge = options.maxEdge ?? 480;
  const quality = options.quality ?? 0.72;
  const maxDataUrlLength = options.maxDataUrlLength ?? MAX_CLOUD_PHOTO_DATA_URL_LENGTH;

  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return readFileAsDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await decodeImageFromSrc(objectUrl);
    const bounded = renderImageToBoundedDataUrl(img, maxEdge, quality, maxDataUrlLength);
    if (bounded) {
      return bounded;
    }
  } catch {
    // Fall through to raw size check below
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (rawDataUrl.startsWith('data:image/') && rawDataUrl.length <= maxDataUrlLength) {
    return rawDataUrl;
  }
  throw new Error('image_too_large');
}

export async function compressDataUrlToLimit(
  dataUrl: string,
  maxDataUrlLength = MAX_CLOUD_PHOTO_DATA_URL_LENGTH
): Promise<string> {
  if (!dataUrl.startsWith('data:image/') || dataUrl.length <= maxDataUrlLength) {
    return dataUrl;
  }
  if (typeof document === 'undefined') {
    return dataUrl;
  }
  try {
    const img = await decodeImageFromSrc(dataUrl);
    return renderImageToBoundedDataUrl(img, 480, 0.72, maxDataUrlLength) ?? dataUrl;
  } catch {
    return dataUrl;
  }
}
