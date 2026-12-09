// E2E Tahap 45: investasi — rekening Investasi, posisi manual, nilai pasar → kekayaan bersih, beli = transfer (bukan pengeluaran), backup.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "investor"); await p.fill("#email", `inv${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = async (url, data) => (await p.request.post(BASE + url, { data, headers: H }));
  const nw = async () => (await (await p.request.get(BASE + "/api/net-worth")).json());

  // tanpa aset: keadaan kosong dengan tombol tambah (rekening Investasi dibuat otomatis saat menambah)
  await p.goto(BASE + "/investasi");
  await p.waitForSelector("text=Belum ada aset.");
  ok(true, "tanpa aset: keadaan kosong dengan ajakan menambah");

  const bank = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 })).json();
  const invAcc = await (await post("/api/accounts", { name: "Bibit", type: "investment", initial_balance: 0 })).json();
  ok(!!bank.id && !!invAcc.id, "rekening bertipe investment dapat dibuat");
  const before = (await nw()).net_worth;

  // beli = transfer: bukan pengeluaran, kekayaan bersih tetap
  const tr = await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", amount: 1000000, account_id: bank.id, to_account_id: invAcc.id, occurred_at: new Date().toISOString(), source: "manual" });
  ok(tr.ok(), "beli investasi lewat transfer");
  ok(Number((await nw()).net_worth) === Number(before), "beli investasi tidak mengubah kekayaan bersih");
  const rep = await (await p.request.get(BASE + "/api/transactions?kind=expense")).json();
  ok(rep.total === 0, "beli investasi bukan pengeluaran");

  // posisi hanya pada rekening investasi
  const bad = await post("/api/investments", { account_id: bank.id, name: "X", cost_basis: 1, market_value: 1 });
  ok(!bad.ok(), "posisi pada rekening bank ditolak");

  // UI: tambah posisi
  await p.goto(BASE + "/investasi");
  await p.waitForSelector('[data-testid="inv-add"]');
  await p.click('[data-testid="inv-add"]');
  await p.click('[data-kind="mutual_fund"]');
  await p.fill("#ia-name", "Reksa Dana Pasar Uang");
  await p.fill("#ia-amount", "1000000");
  await p.fill("#ia-value", "1100000");
  await p.click('[data-testid="ia-save"]');
  await p.waitForSelector('[data-testid="inv-list"]');
  const list = await p.locator('[data-testid="inv-list"]').innerText();
  ok(/Reksa Dana Pasar Uang/.test(list) && /1\.100\.000/.test(list), "posisi tampil dengan nilai pasar");
  ok(/\+.*100\.000/.test(await p.locator('[data-testid="inv-unrealized"]').innerText()), "untung belum terealisasi +100.000 (bertanda)");
  ok(Number((await nw()).net_worth) === Number(before) + 100000, "kekayaan bersih naik sebesar untung belum terealisasi");
  const rep2 = await (await p.request.get(BASE + "/api/transactions?kind=income")).json();
  ok(rep2.total === 0, "untung belum terealisasi bukan pemasukan");

  // backup memuat posisi; sinkronisasi memuatnya
  const bk = await (await p.request.get(BASE + "/api/backup")).json();
  ok((bk.tables.investment_holdings ?? []).length === 1, "cadangan memuat posisi investasi");
  const sync = await (await p.request.get(BASE + "/api/sync?since=0&limit=1000")).json();
  ok(sync.changes.some((c) => c.table === "investment_holdings"), "sinkronisasi memuat posisi investasi");

  // hapus posisi: saldo rekening investasi tidak berubah
  await p.click("[data-holding]");
  await p.click('[data-testid="inv-detail"] button:has-text("Hapus")');
  await p.click('[role=dialog] button:has-text("Hapus")');
  await p.waitForSelector("text=Belum ada aset.");
  const dash = await p.request.get(BASE + "/api/dashboard?start=" + encodeURIComponent(new Date(Date.now() - 864e5 * 30).toISOString()) + "&end=" + encodeURIComponent(new Date(Date.now() + 864e5).toISOString()));
  ok(dash.ok(), "dashboard tetap berfungsi setelah posisi dihapus");
  ok(Number((await nw()).net_worth) === Number(before), "setelah posisi dihapus kembali dihitung pada modal");

  ok(errors.length === 0, "tanpa error halaman" + (errors.length ? ": " + errors.join("; ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
