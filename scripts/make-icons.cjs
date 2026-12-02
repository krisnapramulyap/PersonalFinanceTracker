// Membuat ikon PNG PWA dari SVG memakai Playwright (Chromium). Jalankan: node scripts/make-icons.cjs
const { chromium } = require("playwright");
const path = require("path");

const svg = (size, pad) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#059669"/>
  <g transform="translate(${pad} ${pad}) scale(${(64 - pad * 2) / 64})">
    <path d="M14 42l11-12 8 7 15-17" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="48" cy="20" r="4" fill="#fff"/>
  </g>
</svg>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const out = path.join(__dirname, "..", "public", "icons");
  const jobs = [
    ["icon-192.png", 192, 8], ["icon-512.png", 512, 8],
    ["maskable-512.png", 512, 14], // area aman lebih besar untuk ikon maskable
    ["apple-touch-icon.png", 180, 8],
  ];
  for (const [name, size, pad] of jobs) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0">${svg(size, pad)}</body>`);
    await page.screenshot({ path: path.join(out, name), omitBackground: false });
  }
  await browser.close();
  console.log("ikon dibuat");
})();
