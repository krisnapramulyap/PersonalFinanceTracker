// E2E Tahap 17: pintasan PWA (manifest + tautan ?add=) dan tips multi-transaksi.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "pintasan"); await p.fill("#email", `pintasan${stamp}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const man = await (await p.request.get(BASE + "/manifest.webmanifest")).json();
  const urls = (man.shortcuts || []).map((s) => s.url);
  ok(["/dashboard?add=1", "/dashboard?add=voice", "/dashboard?add=scan", "/transaksi"].every((u) => urls.includes(u)), "manifest memuat 4 pintasan: " + urls.join(", "));

  await p.goto(BASE + "/dashboard?add=voice");
  await p.waitForSelector('[data-testid="multi-tip"]', { timeout: 15000 });
  ok(/dan/.test(await p.locator('[data-testid="multi-tip"]').innerText()), "?add=voice langsung membuka input kalimat + tips multi-transaksi");
  ok(!/add=/.test(p.url()), "parameter ?add dibersihkan dari URL");
  await p.keyboard.press("Escape");

  await p.goto(BASE + "/dashboard?add=scan");
  await p.waitForSelector('[role="dialog"]', { timeout: 15000 });
  ok((await p.locator('[data-testid="multi-tip"]').count()) === 0 && (await p.locator('[role="dialog"]').count()) >= 1, "?add=scan membuka dialog scan (bukan input kalimat)");
  await p.keyboard.press("Escape");

  await p.goto(BASE + "/dashboard?add=1");
  await p.waitForSelector('[role="dialog"]', { timeout: 15000 });
  ok(true, "?add=1 tetap membuka pilihan input");

  ok(errors.length === 0, "tanpa error browser " + (errors.length ? "Error browser: [" + errors.join("|") + "]" : ""));
  await browser.close();
})().catch((e) => { console.log("GAGAL " + e.message); process.exit(1); });
