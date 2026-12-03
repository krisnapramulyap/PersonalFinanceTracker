import assert from "node:assert/strict";
import { test } from "node:test";
import { adaptiveThreshold, flattenIllumination, localMean, ocrSize, stretchContrast, toGray } from "./ocr-prep";

/** Teks "I" gelap (nilai 40) di atas latar bergradasi 60..250 (bayangan di kiri). */
function shadowed(w: number, h: number) {
  const g = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = Math.round(60 + (190 * x) / (w - 1));
  const marks: number[] = [];
  for (const cx of [8, 30, 52, 74]) for (let y = 4; y < h - 4; y++) { g[y * w + cx] = Math.round(g[y * w + cx] * 0.35); marks.push(y * w + cx); }
  return { g, marks };
}

test("toGray memakai luminans", () => {
  const g = toGray(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]), 3);
  assert.deepEqual([...g], [76, 150, 29]);
});

test("rata-rata lokal pada citra seragam", () => {
  const m = localMean(new Uint8ClampedArray(100).fill(100), 10, 10, 5);
  assert.ok([...m].every((v) => Math.abs(v - 100) < 1e-3));
});

test("ambang adaptif memisahkan teks dari latar bergradasi (bayangan)", () => {
  const w = 80, h = 24;
  const { g, marks } = shadowed(w, h);
  const bin = adaptiveThreshold(g, w, h, 21, 0.85);
  const textBlack = marks.filter((i) => bin[i] === 0).length / marks.length;
  const bgWhite = [...bin].filter((v, i) => !marks.includes(i) && v === 255).length / (w * h - marks.length);
  assert.ok(textBlack > 0.9, `teks hitam ${textBlack}`);
  assert.ok(bgWhite > 0.95, `latar putih ${bgWhite}`);
  // ambang global tunggal gagal di sisi gelap: bukti perlunya adaptif
  const global = [...g].map((v) => (v < 128 ? 0 : 255));
  assert.ok(global.filter((v) => v === 0).length > marks.length * 3);
});

test("perataan cahaya membuat latar kiri & kanan setara", () => {
  const w = 80, h = 24;
  const { g } = shadowed(w, h);
  const flat = flattenIllumination(g, w, h, 21);
  const left = flat[12 * w + 20], right = flat[12 * w + 60];
  assert.ok(Math.abs(left - right) < 25, `${left} vs ${right}`);
});

test("regangan kontras untuk kertas pudar", () => {
  const g = new Uint8ClampedArray(1000);
  for (let i = 0; i < 1000; i++) g[i] = 140 + (i % 2 ? 40 : 0); // 140..180
  const s = stretchContrast(g, 0.01);
  assert.ok(Math.min(...s) <= 5 && Math.max(...s) >= 250);
});

test("ukuran OCR: perbesar foto kecil, batasi foto raksasa", () => {
  assert.deepEqual(ocrSize(700, 1000), { w: 1400, h: 2000 });
  const big = ocrSize(6000, 8000);
  assert.ok(Math.max(big.w, big.h) <= 3000);
  assert.deepEqual(ocrSize(1500, 2000), { w: 1500, h: 2000 });
});
