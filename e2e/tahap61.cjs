// E2E Tahap 61: periode anggaran gajian + rollover + jatah harian (API + UI) + cadangan memuat preferensi periode.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "per"); await p.fill("#email", `pr${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const cats = await get("/api/ref");
  const cat = (cats.categories || []).find((c) => c.kind === "expense");
  ok(!!cat, "kategori pengeluaran tersedia");
  const month = new Date().toISOString().slice(0, 7);
  ok((await send("POST", "/api/budgets", { category_id: cat.id, month, amount: 1000000 })).ok(), "anggaran dibuat");

  const def = await get(`/api/budgets?month=${month}`);
  ok(def.period && def.period.mode === "month" && def.period.rollover === false, "default: bulan kalender tanpa rollover");
  ok(def.period.start === `${month}-01`, "periode bulan kalender mulai tgl 1");

  ok((await send("PUT", "/api/budgets/period", { period_mode: "payday", payday_day: null, budget_rollover: false })).status() === 400, "mode gajian tanpa tanggal ditolak");
  ok((await send("PUT", "/api/budgets/period", { period_mode: "payday", payday_day: 32, budget_rollover: false })).status() === 400, "tanggal gajian 32 ditolak");
  ok((await send("PUT", "/api/budgets/period", { period_mode: "payday", payday_day: 25, budget_rollover: true })).ok(), "mode gajian 25 + rollover disimpan");

  const pd = await get(`/api/budgets?month=${month}`);
  ok(pd.period.mode === "payday" && pd.period.start.endsWith("-25") && pd.period.rollover === true, "periode mengikuti tanggal gajian & rollover aktif");
  ok(pd.period.days >= 28 && pd.period.days <= 31, "panjang periode wajar");
  ok(pd.budgets.length === 1 && Number(pd.budgets[0].limit) === 1000000 && Number(pd.budgets[0].carry) === 0, "tanpa riwayat: carry 0, limit = anggaran");
  ok(typeof pd.total_budget === "number" || !isNaN(Number(pd.total_budget)), "ringkasan memuat total anggaran");

  // UI: halaman membuka periode yang SEDANG berjalan (sebelum tgl 25 = periode yang dimulai bulan lalu)
  const running = await p.evaluate(() => {
    const n = new Date();
    const s = new Date(n.getFullYear(), n.getMonth() - (n.getDate() >= 25 ? 0 : 1), 1);
    return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}`;
  });
  if (running !== month) await send("POST", "/api/budgets", { category_id: cat.id, month: running, amount: 1000000 });
  await p.goto(BASE + "/anggaran");
  await p.waitForSelector('[data-testid="bg-summary"], [data-testid="bg-list"]', { timeout: 15000 });
  ok(await p.locator('[data-testid="bg-range"]').count() === 1, "UI menampilkan rentang periode gajian");
  ok(await p.locator('[data-testid="bg-daily"]').count() === 1, "jatah harian tampil untuk periode yang sedang berjalan");
  const range = p.locator('[data-testid="bg-range"]');
  ok((await range.innerText()).includes(`${running}-25`), "rentang yang dibuka dimulai pada gajian terakhir");
  ok(await p.getByText("Perkiraan akhir bulan").count() === 0, "mode gajian tidak menyebut proyeksi 'akhir bulan'");

  // UI: ubah kembali lewat dialog
  await p.click('button[aria-label="Periode & rollover"]');
  await p.selectOption("#bg-pmode", "month");
  await p.click('[role=dialog] button:has-text("Simpan")');
  await p.waitForSelector("#bg-pmode", { state: "detached" });
  const back = await get(`/api/budgets?month=${month}`);
  ok(back.period.mode === "month", "dialog mengembalikan ke bulan kalender");

  // UI: setelah preferensi disimpan, halaman kembali ke periode berjalan walau sedang melihat periode lain
  await range.waitFor({ state: "detached" });
  await p.click('button[aria-label="Bulan sebelumnya"]');
  await p.click('button[aria-label="Periode & rollover"]');
  await p.selectOption("#bg-pmode", "payday");
  await p.fill("#bg-payday", "25");
  await p.click('[role=dialog] button:has-text("Simpan")');
  const jumped = await p.waitForFunction((s) => document.querySelector('[data-testid="bg-range"]')?.textContent.includes(s), `${running}-25`, { timeout: 15000 }).then(() => true, () => false);
  ok(jumped, "simpan preferensi membuka periode yang sedang berjalan");

  // cadangan memuat & memulihkan preferensi
  await send("PUT", "/api/budgets/period", { period_mode: "payday", payday_day: 10, budget_rollover: true });
  const bk = await (await p.request.get(BASE + "/api/backup")).json();
  ok(bk.profile.period_mode === "payday" && bk.profile.payday_day === 10 && bk.profile.budget_rollover === true, "cadangan memuat preferensi periode");
  await send("PUT", "/api/budgets/period", { period_mode: "month", payday_day: null, budget_rollover: false });
  const rs = await p.request.post(BASE + "/api/backup/restore?confirm=replace", { data: JSON.stringify(bk), headers: { ...H, "content-type": "application/json" } });
  const after = await get("/api/budgets/period");
  ok(rs.ok() && after.period_mode === "payday" && after.payday_day === 10 && after.budget_rollover === true, "pemulihan mengembalikan preferensi periode");
  await browser.close();
})();
