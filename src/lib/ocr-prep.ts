/**
 * Pra-pemrosesan gambar sebelum OCR (fungsi murni di atas array piksel; mudah diuji).
 * Foto struk biasanya miring terang-gelap (bayangan, kertas pudar). Tesseract jauh lebih akurat bila latar diratakan
 * dan teks dibuat gelap penuh di atas latar terang.
 */

/** RGBA -> abu-abu (luminans). */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, pixels: number): Uint8ClampedArray {
  const g = new Uint8ClampedArray(pixels);
  for (let i = 0, j = 0; i < pixels; i++, j += 4) g[i] = (rgba[j] * 299 + rgba[j + 1] * 587 + rgba[j + 2] * 114) / 1000;
  return g;
}

/** Rata-rata lokal (jendela win x win) lewat citra integral: O(piksel). */
export function localMean(gray: Uint8ClampedArray, w: number, h: number, win: number): Float32Array {
  const W = w + 1;
  const integ = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      integ[(y + 1) * W + x + 1] = integ[y * W + x + 1] + row;
    }
  }
  const r = Math.max(1, win >> 1);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integ[y1 * W + x1] - integ[y0 * W + x1] - integ[y1 * W + x0] + integ[y0 * W + x0];
      out[y * w + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Ratakan pencahayaan: bagi dengan rata-rata lokal sehingga latar ≈ putih di seluruh foto (menghilangkan bayangan/gradasi). */
export function flattenIllumination(gray: Uint8ClampedArray, w: number, h: number, win = Math.max(25, Math.round(Math.min(w, h) / 8) | 1)): Uint8ClampedArray {
  const bg = localMean(gray, w, h, win);
  const out = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) out[i] = Math.min(255, (gray[i] / Math.max(bg[i], 1)) * 235);
  return out;
}

/** Regangkan kontras antara persentil bawah/atas (kertas pudar menjadi jelas). */
export function stretchContrast(gray: Uint8ClampedArray, clip = 0.01): Uint8ClampedArray {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const cut = gray.length * clip;
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > cut) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > cut) { hi = v; break; } }
  const out = new Uint8ClampedArray(gray.length);
  const range = Math.max(hi - lo, 1);
  for (let i = 0; i < gray.length; i++) out[i] = ((gray[i] - lo) * 255) / range;
  return out;
}

/** Ambang adaptif: piksel jauh lebih gelap dari sekitarnya -> hitam, selain itu putih. */
export function adaptiveThreshold(gray: Uint8ClampedArray, w: number, h: number, win = Math.max(15, Math.round(w / 20) | 1), ratio = 0.85): Uint8ClampedArray {
  const bg = localMean(gray, w, h, win);
  const out = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) out[i] = gray[i] < bg[i] * ratio ? 0 : 255;
  return out;
}

/** Abu-abu -> RGBA (untuk digambar ke canvas). */
export function grayToRgba(gray: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gray.length * 4);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) { out[j] = out[j + 1] = out[j + 2] = gray[i]; out[j + 3] = 255; }
  return out;
}

/** Ukuran target OCR: teks struk kecil perlu resolusi cukup (>= ~1400px lebar), tetapi dibatasi agar tetap cepat di HP. */
export function ocrSize(w: number, h: number, maxSide = 3000, minWidth = 1400): { w: number; h: number } {
  let scale = 1;
  if (Math.min(w, h) < minWidth) scale = Math.min(2.5, minWidth / Math.min(w, h));
  if (Math.max(w, h) * scale > maxSide) scale = maxSide / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}
