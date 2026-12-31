export interface StorageHealth {
  usedBytes: number;
  limitBytes: number;
  usedMB: number;
  limitMB: number;
  pct: number;
  level: 'ok' | 'warn' | 'critical';
}

const APPROX_LIMIT_BYTES = 5 * 1024 * 1024; // Typical browser localStorage ~5 MB quota

/** Estimate current browser localStorage usage across all keys (UTF-16 ≈ 2 bytes/char). */
export function getStorageHealth(): StorageHealth {
  let usedBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) || '';
      usedBytes += (k.length + v.length) * 2;
    }
  } catch {
    // ignore storage errors
  }
  const pct = Math.min(100, Math.round((usedBytes / APPROX_LIMIT_BYTES) * 100));
  const usedMB = Math.round((usedBytes / (1024 * 1024)) * 100) / 100;
  const level = pct >= 85 ? 'critical' : pct >= 65 ? 'warn' : 'ok';
  return {
    usedBytes,
    limitBytes: APPROX_LIMIT_BYTES,
    usedMB,
    limitMB: 5,
    pct,
    level,
  };
}

/** Compress an image file in-browser via canvas so bills/photos use ~60-120 KB instead of MBs. */
export function compressImageToDataUrl(
  file: File,
  maxDim = 1000,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > h && w > maxDim) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else if (h > maxDim) {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
