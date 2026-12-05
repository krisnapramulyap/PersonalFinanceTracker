"use client";
/**
 * OCR struk di perangkat (Tesseract.js, gratis, tanpa API key). Aset di-host sendiri di /ocr (lihat scripts/copy-ocr-assets.cjs).
 *
 * Akurasi bergantung pada gambar masukan, jadi pembacaan dilakukan bertahap dan hasil terbaik dipilih:
 *  1. cahaya diratakan (bayangan hilang) + kontras diregangkan, mode satu blok teks;
 *  2. bila total belum meyakinkan: ambang adaptif hitam-putih;
 *  3. bila masih ragu: abu-abu biasa dengan mode satu kolom.
 * Pembacaan berhenti lebih awal begitu total terverifikasi silang (cocok dengan tunai−kembali atau jumlah item).
 */
import { parseReceiptText, type ParsedReceipt } from "@/lib/nlp/receipt";
import { adaptiveThreshold, flattenIllumination, grayToRgba, ocrSize, stretchContrast, toGray } from "@/lib/ocr-prep";

export interface ReceiptRead { parsed: ParsedReceipt; text: string; confidence: number; passes: string[]; /** tahap-tahap OCR tidak sepakat soal total: periksa angkanya */ unsure: boolean }

interface Decoded { w: number; h: number; gray: Uint8ClampedArray }

async function decode(file: Blob): Promise<Decoded> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { w, h } = ocrSize(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return { w, h, gray: toGray(ctx.getImageData(0, 0, w, h).data, w * h) };
}

function grayBlob(gray: Uint8ClampedArray, w: number, h: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(grayToRgba(gray) as unknown as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}

const RANK = { verified: 3, keyword: 2, guess: 1, none: 0 } as const;
const score = (p: ParsedReceipt, conf: number) => RANK[p.totalCheck ?? "none"] * 100 + conf + Math.min(p.items.length, 10) * 2 + (p.merchant ? 5 : 0);
const good = (p: ParsedReceipt, conf: number) => (p.totalCheck === "verified" && conf >= 35) || (p.totalCheck === "keyword" && conf >= 92);

export async function readReceipt(file: Blob, onProgress?: (pct: number) => void): Promise<ReceiptRead> {
  const img = await decode(file);
  const { createWorker } = await import("tesseract.js");
  let pass = 0;
  const worker = await createWorker(["ind", "eng"], 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr/lang",
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.(Math.min(99, Math.round((pass * 100 + m.progress * 100) / 3)));
    },
  });
  try {
    await worker.setParameters({ preserve_interword_spaces: "1", user_defined_dpi: "300" });
    const flat = stretchContrast(flattenIllumination(img.gray, img.w, img.h));
    const variants: { name: string; psm: string; make: () => Uint8ClampedArray }[] = [
      { name: "rata-cahaya", psm: "6", make: () => flat },
      { name: "hitam-putih", psm: "6", make: () => adaptiveThreshold(flat, img.w, img.h) },
      { name: "abu-abu", psm: "4", make: () => stretchContrast(img.gray) },
    ];
    const tried: string[] = [];
    const results: { read: ReceiptRead; sc: number }[] = [];
    for (pass = 0; pass < variants.length; pass++) {
      const v = variants[pass];
      await worker.setParameters({ tessedit_pageseg_mode: v.psm as never });
      const { data } = await worker.recognize(await grayBlob(v.make(), img.w, img.h));
      const parsed = parseReceiptText(data.text);
      const sc = score(parsed, data.confidence);
      (globalThis as { __sftOcrLog?: (m: object) => void }).__sftOcrLog?.({ pass: v.name, conf: Math.round(data.confidence), total: parsed.total, check: parsed.totalCheck, text: data.text }); // diagnostik opsional (dipakai pengukuran e2e)
      tried.push(v.name);
      results.push({ read: { parsed, text: data.text, confidence: data.confidence, passes: tried, unsure: false }, sc });
      if (good(parsed, data.confidence)) break;
    }
    onProgress?.(100);
    // pilih hasil terbaik; bila beberapa tahap sepakat pada total yang lain (mayoritas), pakai yang sepakat
    results.sort((a, b) => b.sc - a.sc);
    const votes = new Map<number, number>();
    for (const r of results) if (r.read.parsed.total) votes.set(r.read.parsed.total, (votes.get(r.read.parsed.total) ?? 0) + 1);
    const top = results[0];
    const topVotes = votes.get(top.read.parsed.total ?? -1) ?? 0;
    const majority = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    const pick = majority && majority[1] >= 2 && majority[1] > topVotes ? results.find((r) => r.read.parsed.total === majority[0])!.read : top.read;
    const agreeing = votes.get(pick.parsed.total ?? -1) ?? 0;
    pick.unsure = pick.parsed.totalCheck !== "verified" && results.length > 1 && agreeing < 2;
    return pick;
  } finally {
    await worker.terminate();
  }
}
