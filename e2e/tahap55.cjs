// E2E Tahap 55: PWA — service worker terdaftar & aktif, ada penanganan sync, tidak skipWaiting otomatis.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "pwa"); await p.fill("#email", `pw${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  const reg = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; return { scope: r.scope, active: !!r.active }; });
  ok(reg.active, "service worker aktif");
  const src = await (await p.request.get(BASE + "/sw.js")).text();
  ok(/const VERSION = "v5"/.test(src) && src.includes("sft-flush") && src.includes("FLUSH_QUEUE"), "sw v5 memuat Background Sync");
  const install = src.slice(src.indexOf('addEventListener("install"'), src.indexOf('addEventListener("activate"'));
  ok(!install.includes("skipWaiting"), "pembaruan menunggu 'Muat ulang' dari pengguna");
  await browser.close();
})();
