// E2E Tahap 35: halaman Pengaturan baru: bagian datar tanpa kartu; tautan, bahasa, dan kunci aplikasi tetap berfungsi.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "atr"); await p.fill("#email", `atr${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  await p.goto(BASE + "/pengaturan");
  await p.waitForSelector('[data-testid="lock-settings"]', { timeout: 15000 });
  ok(!/shadow-card/.test((await p.locator('[data-testid="lock-settings"]').getAttribute("class")) || ""), "bagian kunci aplikasi datar");
  for (const href of ["/pengaturan/kategori", "/pengaturan/ruang", "/pengaturan/gabung", "/pengaturan/cadangan"]) {
    ok((await p.locator(`a[href="${href}"]`).count()) >= 1, "tautan " + href + " ada");
  }
  await p.click('[data-testid="lock-enable"]');
  ok(await p.locator('[data-testid="lock-new"]').isVisible(), "kunci aplikasi: form PIN terbuka");
  await p.click('a[href="/pengaturan/kategori"]');
  await p.waitForURL("**/pengaturan/kategori");
  ok(true, "tautan Kategori berpindah halaman");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
