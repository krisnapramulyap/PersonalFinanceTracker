// E2E Tahap 16: sembunyikan nominal (topeng Rp•••, tersimpan di perangkat, ekspor tetap angka asli).
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "privasi"); await p.fill("#email", `privasi${stamp}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const cat = ref.categories.find((c) => c.kind === "expense");
  const r = await p.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), account_id: ref.accounts[0].id, category_id: cat.id, kind: "expense", amount: 123456, description: "tes privasi", occurred_at: new Date().toISOString() }, headers: H });
  ok(r.ok(), "transaksi contoh dibuat");

  await p.goto(BASE + "/transaksi");
  await p.waitForSelector("text=tes privasi", { state: "attached", timeout: 15000 });
  const body = () => p.locator("main").innerText();
  ok(/123\.456/.test(await body()), "awal: nominal tampil");
  await p.click('[data-testid="hide-amounts"]');
  await p.waitForFunction(() => /Rp•••/.test(document.querySelector("main").innerText), null, { timeout: 15000 });
  { const b = await body(); ok(/Rp•••/.test(b) && !/123\.456/.test(b), "setelah ditekan: nominal diganti Rp•••"); if (!/Rp•••/.test(b)) console.log("DIAG", JSON.stringify(b.slice(0, 600))); }
  ok((await p.locator('[data-testid="hide-amounts"]').getAttribute("aria-pressed")) === "true", "tombol berstatus aktif");

  // tetap tersembunyi di halaman lain dan setelah muat ulang
  await p.goto(BASE + "/dashboard");
  await p.waitForSelector("h1");
  await p.waitForTimeout(1500);
  ok(!/\d{1,3}\.\d{3}/.test(await body()), "dashboard: tidak ada angka rupiah terlihat setelah muat ulang");
  await p.goto(BASE + "/rekening");
  await p.waitForSelector("h1");
  await p.waitForTimeout(1500);
  ok(!/\d{1,3}\.\d{3}/.test(await body()), "rekening: tidak ada angka rupiah terlihat");

  // ekspor CSV tetap angka asli
  const start = new Date(Date.now() - 86400000).toISOString(), end = new Date(Date.now() + 86400000).toISOString();
  const csv = await (await p.request.get(`${BASE}/api/export?format=csv&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`)).text();
  ok(/123456/.test(csv) && !/Rp•••/.test(csv), "ekspor CSV tetap angka asli");

  // tampilkan lagi
  await p.click('[data-testid="hide-amounts"]');
  await p.goto(BASE + "/transaksi");
  await p.waitForSelector("text=tes privasi", { state: "attached" });
  ok(/123\.456/.test(await body()), "ditekan lagi: nominal tampil kembali");

  ok(errors.length === 0, "tanpa error browser " + (errors.length ? "Error browser: [" + errors.join("|") + "]" : ""));
  await browser.close();
})().catch((e) => { console.log("GAGAL " + e.message); process.exit(1); });
