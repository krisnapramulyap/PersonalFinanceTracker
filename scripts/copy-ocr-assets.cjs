// Menyalin aset OCR (Tesseract.js) dari node_modules ke public/ocr agar di-host sendiri (tanpa CDN pihak ketiga).
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "public", "ocr");
const core = path.join(root, "node_modules", "tesseract.js-core");
const worker = path.join(root, "node_modules", "tesseract.js", "dist", "worker.min.js");

if (!fs.existsSync(core) || !fs.existsSync(worker)) { console.log("[ocr] tesseract.js belum terpasang, lewati."); process.exit(0); }
fs.mkdirSync(path.join(out, "lang"), { recursive: true });
fs.copyFileSync(worker, path.join(out, "worker.min.js"));
for (const f of fs.readdirSync(core)) {
  if (/^tesseract-core-(simd-lstm|relaxedsimd-lstm|lstm)\.(js|wasm|wasm\.js)$/.test(f)) fs.copyFileSync(path.join(core, f), path.join(out, f));
}
for (const lang of ["ind", "eng"]) {
  const src = path.join(root, "node_modules", "@tesseract.js-data", lang, "4.0.0_best_int", `${lang}.traineddata.gz`);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(out, "lang", `${lang}.traineddata.gz`));
}
console.log("[ocr] aset OCR disalin ke public/ocr");
