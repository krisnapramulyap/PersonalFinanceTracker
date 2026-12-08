// E2E Tahap 51: refund — tautan ke pengeluaran asal, uang masuk ke rekening, laporan/anggaran netto, bukan pemasukan, batas total, UI.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "refund"); await p.fill("#email", `rf${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).json();
  const acc2 = await (await post("/api/accounts", { name: "Dompet", type: "cash", initial_balance: 0 })).json();
  const ref = await get("/api/ref");
  const cat = ref.categories.find((c) => c.kind === "expense");
  const now = new Date().toISOString();
  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 100000, account_id: acc.id, category_id: cat.id, occurred_at: now, source: "manual", description: "Sepatu" });
  const exId = (await get("/api/transactions?limit=5")).rows.find((t) => t.description === "Sepatu").id;
  const month = now.slice(0, 7);
  const rep = async () => get(`/api/reports?start=${month}-01T00:00:00.000Z&end=${new Date(Date.now() + 86400000 * 40).toISOString()}`);
  const before = await rep();
  ok(Number(before.totals?.expense) === 100000, "awal: pengeluaran 100.000");

  const r1 = await post(`/api/transactions/${exId}/refunds`, { amount: 30000, account_id: acc2.id, client_ref: crypto.randomUUID() });
  ok(r1.ok(), "refund 30.000 ke rekening lain tercatat");
  const refund = await r1.json();
  const after = await rep();
  ok(Number(after.totals.expense) === 70000 && Number(after.totals.income) === 0, "laporan: pengeluaran netto 70.000, refund bukan pemasukan");
  const list = (await get("/api/ref")).accounts;
  ok(Number(list.find((a) => a.id === acc2.id).balance) === 30000, "uang refund masuk ke rekening penerima");
  const info = await get(`/api/transactions/${exId}/refunds`);
  ok(info.refunded === 30000 && info.remaining === 70000, "sisa yang bisa di-refund 70.000");
  ok((await post(`/api/transactions/${exId}/refunds`, { amount: 80000 })).status() === 400, "refund melebihi sisa ditolak");

  const nw = await get("/api/net-worth");
  ok(Number(nw.net_worth) === 1000000 - 100000 + 30000, "kekayaan bersih = saldo awal − belanja + refund");

  // refund tidak bisa diubah lewat form transaksi biasa; bisa lewat /api/refunds
  const patch = await p.request.patch(BASE + `/api/refunds/${refund.id}`, { data: { amount: 50000, account_id: acc2.id, occurred_at: now, note: "tambah" }, headers: H });
  ok(patch.ok(), "ubah nominal refund");
  ok(Number((await rep()).totals.expense) === 50000, "pengeluaran netto menjadi 50.000");
  ok(!(await p.request.patch(BASE + `/api/transactions/${refund.transaction_id}`, { data: { account_id: acc2.id, category_id: cat.id, amount: 1, occurred_at: now }, headers: H })).ok(), "refund tidak diubah lewat PATCH transaksi biasa");

  // UI: detail pengeluaran menampilkan refund + tombol catat
  await p.goto(BASE + "/transaksi");
  const row = p.locator("tr", { hasText: "Sepatu", hasNotText: "Refund" }).first();
  await row.waitFor();
  await row.click();
  await p.waitForSelector('[data-testid="refund-section"]');
  ok((await p.locator('[data-testid="refund-item"]').count()) === 1, "UI: refund tampil di detail pengeluaran");
  await p.click('[data-testid="refund-open"]');
  await p.fill('[data-testid="refund-amount"]', "10000");
  await p.click('[data-testid="refund-save"]');
  await p.waitForFunction(() => document.querySelectorAll('[data-testid="refund-item"]').length === 2);
  ok(Number((await rep()).totals.expense) === 40000, "UI: refund kedua → pengeluaran 40.000");

  // hapus refund mengembalikan pengeluaran; pengeluaran asal yang punya refund tidak bisa dihapus
  ok(!(await p.request.delete(BASE + `/api/transactions/${exId}`, { headers: H })).ok(), "pengeluaran asal yang punya refund tidak bisa dihapus");
  ok((await p.request.delete(BASE + `/api/refunds/${refund.id}`, { headers: H })).ok(), "hapus refund");
  ok(Number((await rep()).totals.expense) === 90000, "pengeluaran kembali (hanya refund 10.000 tersisa)");

  // backup tidak merusak tautan
  const bk = await (await p.request.get(BASE + "/api/backup")).json();
  ok(Array.isArray(bk.tables.transaction_refunds) && bk.tables.transaction_refunds.length === 1, "backup memuat tautan refund");
  const rs = await p.request.post(BASE + "/api/backup/restore?confirm=replace", { data: bk, headers: { ...H, "content-type": "application/json" } });
  ok(rs.ok(), "pulihkan backup dengan refund");
  ok(Number((await rep()).totals.expense) === 90000, "setelah pulih: pengeluaran netto sama");
  await browser.close();
})();
