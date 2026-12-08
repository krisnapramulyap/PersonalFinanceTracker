// E2E Tahap 38: PWA: service worker v5, tanpa cache API keuangan, halaman offline, pemulihan saat online.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "allow" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "pwa"); await p.fill("#email", `pwa${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const reg = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  ok(reg, "service worker aktif");
  await p.goto(BASE + "/transaksi");
  await p.waitForSelector("h1");
  await p.waitForTimeout(800);
  const caches1 = await p.evaluate(async () => {
    const out = {};
    for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname);
    return out;
  });
  ok(Object.keys(caches1).some((k) => k.endsWith("-v5")), "cache versi v5 (cache ikon lama dibuang)");
  ok(!Object.values(caches1).flat().some((u) => u.startsWith("/api/")), "tidak ada respons /api/ di cache SW");
  ok(!Object.values(caches1).flat().some((u) => u === "/dashboard" || u === "/transaksi"), "halaman terautentikasi tidak di-cache");

  await ctx.setOffline(true);
  await p.goto(BASE + "/dashboard").catch(() => {});
  const body = await p.locator("body").innerText();
  ok(/offline|koneksi|internet/i.test(body), "navigasi offline menampilkan halaman offline");
  const outside = await p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll("[data-testid=offline-snapshot]").forEach((e) => e.remove()); return c.innerText || c.textContent || ""; });
  ok(!/Rp\s?\d/.test(outside), "nominal hanya muncul di cuplikan berlabel (baca-saja), tidak di bagian lain halaman offline");
  await ctx.setOffline(false);
  // halaman offline mengalihkan sendiri ke /dashboard saat online; hindari balapan dengan goto
  await p.goto(BASE + "/dashboard").catch(() => {});
  await p.waitForURL("**/dashboard", { timeout: 15000 });
  await p.waitForSelector("h1, [data-testid=net-worth]", { timeout: 15000 });
  ok(true, "pulih saat online");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
