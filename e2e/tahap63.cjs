// E2E Tahap 63: insight/analisis memakai periode keuangan pengguna (bulan kalender atau gajian).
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
  await p.fill("#name", "ins"); await p.fill("#email", `in${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await send("POST", "/api/accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).json();
  const cat = (await get("/api/ref")).categories.find((c) => c.kind === "expense");
  const now = new Date();
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1); yesterday.setHours(12, 0, 0, 0);
  const early = new Date(now); early.setHours(0, 5, 0, 0);
  const entry = (amount, at) => send("POST", "/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount, account_id: acc.id, category_id: cat.id, occurred_at: at.toISOString(), source: "manual" });
  ok((await entry(30000, early)).ok() && (await entry(70000, yesterday)).ok(), "dua pengeluaran dicatat (hari ini 30.000, kemarin 70.000)");

  const sameMonth = yesterday.getMonth() === now.getMonth();
  const cal = (await get("/api/insights?tz=Asia/Jakarta")).summary;
  ok(Number(cal.curExpense) === (sameMonth ? 100000 : 30000), "bulan kalender: perilaku lama (cur = bulan berjalan)");
  ok(cal.period && cal.period.mode === "month" && cal.period.start.endsWith("-01"), "ringkasan memuat periode (bulan kalender)");

  ok((await send("PUT", "/api/budgets/period", { period_mode: "payday", payday_day: now.getDate(), budget_rollover: false })).ok(), "mode gajian = tanggal hari ini");
  const pay = (await get("/api/insights?tz=Asia/Jakarta")).summary;
  ok(pay.period.mode === "payday" && pay.period.start === ymd(now), "periode gajian dimulai hari ini");
  ok(Number(pay.curExpense) === 30000, "analisis: pengeluaran periode berjalan = 30.000 (kemarin tidak ikut)");
  ok(Number(pay.prevExpense) === 70000, "analisis: periode sebelumnya memuat 70.000");
  ok(pay.daysElapsed === 1, "hari ke-1 dalam periode");
  ok(pay.daysInMonth >= 28 && pay.daysInMonth <= 31, "panjang periode wajar");
  ok(Number(pay.avgMonthlyExpense) === 70000, "rata-rata periode lalu dihitung per periode (70.000)");
  ok(pay.categories.length === 1 && Number(pay.categories[0].cur) === 30000 && Number(pay.categories[0].prev) === 70000, "kategori: cur 30.000, prev 70.000");

  // anggaran + rollover tercermin di insight (batas = anggaran + carry)
  await send("POST", "/api/budgets", { category_id: cat.id, month: ymd(now).slice(0, 7), amount: 100000 });
  const withB = (await get("/api/insights?tz=Asia/Jakarta")).summary;
  ok(withB.budgets.length === 1 && Number(withB.budgets[0].amount) === 100000 && Number(withB.budgets[0].spent) === 30000, "insight anggaran mengikuti periode gajian");
  ok((await p.request.get(BASE + "/api/insights?tz=Bukan/Zona")).status() === 400, "zona waktu tidak valid ditolak");
  await send("PUT", "/api/budgets/period", { period_mode: "month", payday_day: null, budget_rollover: false });
  await browser.close();
})();
