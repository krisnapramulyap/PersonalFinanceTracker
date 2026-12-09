// E2E Tahap 47: transaksi investasi — beli/jual/dividen, modal rata-rata, untung terealisasi, harga manual, kas terkait, impor CSV.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "trader"); await p.fill("#email", `trd${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();
  const bal = async (id) => Number((await get("/api/ref")).accounts.find((a) => a.id === id).balance);
  const nw = async () => Number((await get("/api/net-worth")).net_worth);

  const bank = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 })).json();
  const inv = await (await post("/api/accounts", { name: "Bibit", type: "investment", initial_balance: 0 })).json();
  const hold = await (await post("/api/investments", { account_id: inv.id, name: "Reksa A", asset_type: "mutual_fund", cost_basis: 0, market_value: 0 })).json();
  ok(!!hold.id, "aset dibuat");
  const nw0 = await nw();

  // UI: beli 100 unit @ 1.000 + biaya 500, kas dari BCA
  await p.goto(BASE + "/investasi");
  await p.waitForSelector("[data-holding]");
  await p.click("[data-holding]");
  await p.waitForSelector('[data-testid="inv-trades"]');
  await p.click('[data-testid="inv-trades"]');
  await p.fill("#tr-units", "100"); await p.fill("#tr-price", "1000"); await p.fill("#tr-fee", "500");
  ok(/100\.000/.test(await p.locator('[data-testid="tr-gross"]').innerText()), "total kotor dihitung 100.000");
  await p.selectOption("#tr-cash", bank.id);
  await p.click('[data-testid="tr-save"]');
  await p.waitForSelector('[data-testid="tr-list"] li');
  ok((await p.locator('[data-testid="pos-units"]').innerText()).trim() === "100", "posisi: 100 unit");
  ok((await bal(bank.id)) === 4899500, "kas berkurang 100.500 lewat transfer (jumlah + biaya)");
  const exp = await get("/api/transactions?kind=expense");
  ok(exp.total === 0, "beli bukan pengeluaran");
  ok((await nw()) === nw0 - 500 + 0 || (await nw()) === nw0 - 500 + 0, "kekayaan bersih turun hanya sebesar biaya (500)");

  // harga manual 1.200 → nilai pasar 120.000
  await p.fill("#pr-price", "1200");
  await p.click('[data-testid="pr-save"]');
  await p.waitForSelector('[data-testid="pr-last"]');
  const h1 = (await get("/api/investments")).holdings[0];
  ok(Number(h1.market_value) === 120000, "nilai pasar = 100 unit x 1.200");
  ok((await nw()) === nw0 - 500 + 20000, "kekayaan bersih naik 20.000 (belum terealisasi)");

  // jual 40 @ 1.500 (biaya 250) kas ke BCA: hasil bersih 59.750; modal dilepas 40 x 1.005 = 40.200; untung 19.550
  // beli lewat UI tercatat pukul 12:00 lokal; jual via API harus sesudahnya agar tes tidak bergantung jam
  const LATER = new Date(Date.now() + 36 * 3600e3).toISOString();
  const sell = await post(`/api/investments/${hold.id}/trades`, { trade_type: "sell", units: 40, price: 1500, fee: 250, cash_account_id: bank.id, occurred_at: LATER });
  ok(sell.ok(), "jual 40 unit");
  const h2 = (await get("/api/investments")).holdings[0];
  ok(Number(h2.units) === 60 && Math.round(Number(h2.realized)) === 19550, "unit 60, untung terealisasi 19.550");
  ok((await bal(bank.id)) === 4899500 + 59750, "kas bertambah 59.750 (hasil − biaya)");

  // jual melebihi unit ditolak
  const over = await post(`/api/investments/${hold.id}/trades`, { trade_type: "sell", units: 61, price: 1500, occurred_at: LATER });
  ok(!over.ok(), "jual melebihi unit ditolak");

  // hapus transaksi jual → kas kembali, unit kembali
  const trades = (await get(`/api/investments/${hold.id}/trades`)).rows;
  const sellRow = trades.find((x) => x.trade_type === "sell");
  const del = await p.request.delete(BASE + `/api/investment-trades/${sellRow.id}`, { headers: H });
  ok(del.ok(), "hapus transaksi jual");
  ok((await bal(bank.id)) === 4899500, "transfer kas ikut dibatalkan");
  ok(Number((await get("/api/investments")).holdings[0].units) === 100, "unit kembali 100");

  // dividen dengan kas terkait → pemasukan biasa
  const dv = await post(`/api/investments/${hold.id}/trades`, { trade_type: "dividend", amount: 3000, cash_account_id: bank.id });
  ok(dv.ok(), "dividen dicatat");
  ok((await get("/api/transactions?kind=income")).total === 1, "dividen tercatat sebagai pemasukan kas");
  ok(Number((await get("/api/investments")).summary.dividends) === 3000, "ringkasan dividen 3.000");

  // impor CSV lewat UI (aset baru, tanpa kas)
  await p.goto(BASE + "/investasi");
  await p.waitForSelector('[data-testid="inv-import"]');
  await p.click('[data-testid="inv-import"]');
  const csv = "tanggal;jenis;nama;unit;harga;biaya\n01/01/2026;Beli;Saham B;10;500;0\n01/02/2026;Jual;Saham B;5;600;0\n01/03/2026;Swap;Saham B;1;1;0";
  await p.fill('[data-testid="imp-text"]', csv);
  ok(/1 bermasalah/.test(await p.locator('[data-testid="imp-preview"]').innerText()), "baris salah dilaporkan");
  ok(await p.locator('[data-testid="imp-run"]').isDisabled(), "impor ditahan selama ada baris bermasalah");
  await p.fill('[data-testid="imp-text"]', csv.split("\n").slice(0, 3).join("\n"));
  await p.click('[data-testid="imp-run"]');
  await p.waitForSelector('[data-testid="inv-list"] >> text=Saham B');
  const b = (await get("/api/investments")).holdings.find((h) => h.name === "Saham B");
  ok(Number(b.units) === 5 && Number(b.realized) === 500, "impor: unit 5, untung terealisasi 500");
  const again = await (await post("/api/investments/import", { account_id: inv.id, rows: [{ date: "2026-01-01", type: "buy", name: "Saham B", units: 10, price: 500, fee: 0 }] })).json();
  ok(again.added === 0 && again.skipped === 1, "impor ulang melewati baris yang sama");

  // pemulihan cadangan: posisi, transaksi, dan harga kembali konsisten
  const snap = await get("/api/backup");
  const beforeH = (await get("/api/investments")).holdings.map((h) => [h.name, Number(h.units), Number(h.cost_basis), Number(h.market_value), Number(h.realized)]).sort();
  const rest = await p.request.post(BASE + "/api/backup/restore?confirm=replace", { data: snap, headers: { ...H, "content-type": "application/json" } });
  ok(rest.ok(), "pemulihan cadangan berhasil");
  const afterH = (await get("/api/investments")).holdings.map((h) => [h.name, Number(h.units), Number(h.cost_basis), Number(h.market_value), Number(h.realized)]).sort();
  ok(JSON.stringify(beforeH) === JSON.stringify(afterH), "posisi sama setelah pemulihan");

  // cadangan & sinkron memuat transaksi/harga
  const bk = await get("/api/backup");
  ok(bk.tables.investment_trades.length >= 4 && bk.tables.investment_prices.length === 1, "cadangan memuat transaksi dan harga");
  const sync = await get("/api/sync?since=0&limit=1000");
  ok(sync.changes.some((c) => c.table === "investment_trades") && sync.changes.some((c) => c.table === "investment_prices"), "sinkronisasi memuat transaksi dan harga");

  ok(errors.length === 0, "tanpa error halaman" + (errors.length ? ": " + errors.join("; ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
