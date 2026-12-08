// E2E Tahap 62: periode gajian dipakai Dashboard, Transaksi, Laporan (satu definisi periode di seluruh aplikasi).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "pg"); await p.fill("#email", `pg${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await send("POST", "/api/accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).json();
  const ref = await get("/api/ref");
  const cat = ref.categories.find((c) => c.kind === "expense");
  const now = new Date();
  const noon = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x.toISOString(); };
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  const entry = (amount, at) => send("POST", "/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount, account_id: acc.id, category_id: cat.id, occurred_at: at, source: "manual" });
  // jangan menembus masa depan: catat hari ini pukul 00:05 agar selalu di masa lalu/sekarang
  const todayEarly = new Date(now); todayEarly.setHours(0, 5, 0, 0);
  ok((await entry(30000, todayEarly.toISOString())).ok(), "pengeluaran hari ini dicatat");
  ok((await entry(70000, noon(yesterday))).ok(), "pengeluaran kemarin dicatat");

  // gajian = tanggal hari ini → periode berjalan dimulai hari ini; kemarin masuk periode lalu
  ok((await send("PUT", "/api/budgets/period", { period_mode: "payday", payday_day: now.getDate(), budget_rollover: false })).ok(), "mode gajian = tanggal hari ini");

  const dashResp = p.waitForResponse((r) => r.url().includes("/api/dashboard?"), { timeout: 20000 });
  await p.goto(BASE + "/dashboard");
  const r = await dashResp;
  const qs = new URL(r.url()).searchParams;
  ok(ymd(new Date(qs.get("start"))) === ymd(now), "Dashboard meminta rentang yang dimulai tanggal gajian (hari ini)");
  const d = await r.json();
  ok(Number(d.expense) === 30000, "Dashboard: pengeluaran periode gajian hanya hari ini (30.000), kemarin tidak ikut");
  ok(await p.locator("button", { hasText: "Periode gajian" }).count() === 1, "label chip 'Periode gajian' tampil");

  // Transaksi: filter periode memakai rentang yang sama
  const txResp = p.waitForResponse((r2) => r2.url().includes("/api/transactions?") && r2.url().includes("from="), { timeout: 20000 });
  await p.goto(BASE + "/transaksi");
  const tr = await (await txResp).json();
  ok(tr.total === 1, "Transaksi (periode gajian): hanya 1 transaksi");

  // Laporan
  const rpResp = p.waitForResponse((r3) => r3.url().includes("/api/reports?"), { timeout: 20000 });
  await p.goto(BASE + "/laporan");
  const rp = await (await rpResp).json();
  ok(Number(rp.totals.expense) === 30000, "Laporan (periode gajian): pengeluaran 30.000");

  // kembali ke bulan kalender
  await send("PUT", "/api/budgets/period", { period_mode: "month", payday_day: null, budget_rollover: false });
  const dashResp2 = p.waitForResponse((r4) => r4.url().includes("/api/dashboard?"), { timeout: 20000 });
  await p.goto(BASE + "/dashboard");
  const d2 = await (await dashResp2).json();
  const sameMonth = yesterday.getMonth() === now.getMonth();
  ok(Number(d2.expense) === (sameMonth ? 100000 : 30000), "bulan kalender: perilaku lama (kemarin ikut bila masih bulan yang sama)");
  ok(await p.locator("button", { hasText: "Bulan ini" }).count() === 1, "label kembali 'Bulan ini'");
  await browser.close();
})();
