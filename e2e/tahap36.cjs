// E2E Tahap 36: halaman masuk/daftar: kepala hijau dan formulir dalam kartu; masuk, keluar, dan masuk lagi tetap berfungsi.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const email = `aut${Date.now()}@example.com`;

  await p.goto(BASE + "/login");
  await p.waitForSelector('[data-testid="auth-panel"]');
  ok(await p.locator('[data-testid="auth-hero"]').isVisible(), "kepala merek tampil");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "tanpa geser samping di 390 px");
  ok((await p.locator('a[href="/forgot-password"]').count()) >= 1, "tautan lupa kata sandi ada");
  ok((await p.locator('a[href="/register"]').count()) >= 1, "tautan daftar ada");

  await p.goto(BASE + "/register");
  await p.fill("#name", "aut"); await p.fill("#email", email); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  ok(true, "daftar lalu masuk ke dashboard");

  const out = await p.request.post(BASE + "/api/auth/logout", { headers: { origin: BASE } });
  ok(out.ok(), "keluar");
  // aplikasi bisa mengalihkan sendiri ke /login setelah keluar; hindari balapan dengan goto
  await p.goto(BASE + "/login").catch(() => {});
  await p.waitForURL("**/login");
  await p.waitForSelector("#email");
  await p.fill("#email", email); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  ok(true, "masuk kembali");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
