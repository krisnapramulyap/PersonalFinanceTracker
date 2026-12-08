// E2E Tahap 67: tagihan kartu kredit per siklus (diturunkan dari transaksi; tidak mengubah saldo).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const iso = (d) => d.toISOString().slice(0, 10);
const addD = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 86400000));
const dayOf = (s) => Number(s.slice(8, 10));
const at = (date) => `${date}T12:00:00.000Z`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "st"); await p.fill("#email", `st${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();
  const post = (url, data) => send("POST", url, data);

  const today = iso(new Date());
  const lastClose = addD(today, -10);            // tagihan terakhir dicetak 10 hari lalu
  const sd = dayOf(lastClose), dd = dayOf(addD(today, 5));
  const bank = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 })).json();
  const cc = await (await post("/api/accounts", { name: "Kartu", type: "credit", initial_balance: 0 })).json();
  const cat = (await get("/api/ref")).categories.find((c) => c.kind === "expense");
  ok((await send("GET", `/api/accounts/${bank.id}/statements`)).status() === 400, "rekening non-kartu ditolak");
  ok((await get(`/api/accounts/${cc.id}/statements?tz=UTC`)).configured === false, "tanpa tanggal cetak: belum dikonfigurasi");
  ok((await send("PUT", `/api/accounts/${cc.id}/card`, { credit_limit: 10000000, statement_day: sd, due_day: dd })).ok(), "atur tanggal cetak & jatuh tempo");

  const spend = (amount, date) => post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount, account_id: cc.id, category_id: cat.id, occurred_at: at(date), source: "manual" });
  await spend(300000, addD(lastClose, -5));      // siklus tercetak
  await spend(200000, addD(lastClose, -1));      // hari terakhir siklus tercetak (inklusif)
  await spend(150000, addD(lastClose, 1));       // hari pertama siklus berjalan
  await spend(50000, addD(today, -3));           // siklus berjalan
  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", amount: 200000, account_id: bank.id, to_account_id: cc.id, occurred_at: at(addD(today, -5)), source: "manual" }); // bayar sebagian setelah cetak
  const nwBefore = JSON.stringify(await get("/api/net-worth"));

  const r = await get(`/api/accounts/${cc.id}/statements?tz=UTC&count=3`);
  ok(r.configured && r.statements.length === 4, "satu siklus berjalan + 3 tercetak");
  const open = r.statements[0], last = r.statements[1];
  ok(open.open && open.start === addD(lastClose, 1), "siklus berjalan dimulai sehari setelah cetak terakhir");
  ok(last.end === lastClose && !last.open, "siklus tercetak terakhir berakhir di tanggal cetak");
  ok(last.purchases === 500000 && last.payments === 0, `siklus tercetak: pembelian 500.000 (termasuk hari terakhir inklusif) — ${last.purchases}`);
  ok(last.statement_amount === 500000 && last.closing_balance === -500000, "tagihan = utang akhir siklus");
  ok(open.purchases === 200000 && open.payments === 200000 && open.opening_balance === -500000 && open.closing_balance === -500000, `siklus berjalan: awal −500.000, beli 200.000, bayar 200.000, akhir −500.000 (${open.closing_balance})`);
  ok(last.paid_after_statement === 200000 && last.settled === false, "baru dibayar 200.000 → belum menutup tagihan");
  ok(open.settled === null, "siklus berjalan belum punya status lunas");
  for (const s of r.statements) ok(Math.abs(s.opening_balance + s.payments + s.other - s.purchases - s.closing_balance) < 0.01, `rekonsiliasi siklus ${s.start}`);
  ok(last.due === addD(today, 5), "jatuh tempo = tanggal jatuh tempo pertama setelah cetak");

  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", amount: 300000, account_id: bank.id, to_account_id: cc.id, occurred_at: at(today), source: "manual" });
  const r2 = await get(`/api/accounts/${cc.id}/statements?tz=UTC&count=1`);
  ok(r2.statements[1].paid_after_statement === 500000 && r2.statements[1].settled === true, "setelah dilunasi: settled = true");
  ok(JSON.stringify(await get("/api/net-worth")) !== nwBefore, "pembayaran memang mengubah saldo lewat transaksi (bukan lewat tagihan)");

  await p.goto(BASE + `/rekening/${cc.id}`);
  await p.waitForSelector('[data-testid="card-statements"]', { timeout: 15000 });
  ok(await p.locator('[data-testid="card-statement"]').count() >= 2, "UI: riwayat tagihan tampil");
  ok((await p.locator('[data-testid="statement-status"]').first().textContent()).length > 0, "UI: status lunas/belum tampil");

  const p2ctx = await browser.newContext(); const p2 = await p2ctx.newPage();
  await p2.goto(BASE + "/register");
  await p2.fill("#name", "st2"); await p2.fill("#email", `st2${Date.now()}@example.com`); await p2.fill("#password", "rahasia123");
  await p2.click("button[type=submit]"); await p2.waitForURL("**/dashboard");
  ok((await p2.request.get(BASE + `/api/accounts/${cc.id}/statements`)).status() === 404, "pengguna lain tidak dapat melihat tagihan");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
