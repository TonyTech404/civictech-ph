export interface OptimizedImageResult {
  base64: string;
  mimeType: 'image/webp' | 'image/jpeg';
  ext: 'webp' | 'jpg';
  width: number;
  height: number;
  originalBytes: number;
  outputBytes: number;
}

const MAX_EDGE = 1600;
const WEBP_QUALITY_PRIMARY = 0.82;
const WEBP_QUALITY_COMPACT = 0.72;
const COMPACT_THRESHOLD_BYTES = 320 * 1024;

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => URL.revokeObjectURL(objectUrl);

    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode();
        }
      } catch {
        // Some browsers reject decode() even when onload succeeded; safe to continue.
      }
      resolve({ img, cleanup });
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('Could not read the selected image.'));
    };

    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode image.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read encoded image.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resize and convert any browser-readable image (including iOS/iPhone HEIC, JPEG, PNG)
 * into a compact WebP while preserving visual quality and staying well within iOS Safari's
 * 16.7MP canvas memory limit.
 */
export async function optimizeImageToWebp(file: File): Promise<OptimizedImageResult> {
  const { img, cleanup } = await loadImageElement(file);
  try {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Image has invalid dimensions.');
    }

    const scale = Math.min(1, MAX_EDGE / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY_PRIMARY);
    if (blob && blob.type === 'image/webp' && blob.size > COMPACT_THRESHOLD_BYTES) {
      const compact = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY_COMPACT);
      if (compact && compact.type === 'image/webp' && compact.size < blob.size) {
        blob = compact;
      }
    }

    let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
    let ext: 'webp' | 'jpg' = 'webp';

    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.84);
      mimeType = 'image/jpeg';
      ext = 'jpg';
    }

    if (!blob) {
      throw new Error('Could not convert image in this browser.');
    }

    const base64 = await blobToBase64(blob);
    // Release canvas backing store promptly on iOS Safari.
    canvas.width = 0;
    canvas.height = 0;

    return {
      base64,
      mimeType,
      ext,
      width,
      height,
      originalBytes: file.size,
      outputBytes: blob.size,
    };
  } finally {
    cleanup();
  }
}
