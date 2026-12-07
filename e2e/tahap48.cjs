// E2E Tahap 48: data kartu kredit — limit, tanggal tagihan/jatuh tempo, pemakaian limit; tidak memengaruhi saldo/kekayaan bersih.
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
  await p.fill("#name", "kartu"); await p.fill("#email", `kartu${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const cc = await (await post("/api/accounts", { name: "Kartu BCA", type: "credit", initial_balance: 0 })).json();
  const bank = await (await post("/api/accounts", { name: "Bank", type: "bank", initial_balance: 1000000 })).json();
  const cat = (await get("/api/ref")).categories.find((c) => c.kind === "expense");
  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 2500000, account_id: cc.id, category_id: cat.id, occurred_at: new Date().toISOString(), description: "belanja", source: "manual" });
  const nw0 = Number((await get("/api/net-worth")).net_worth);

  await p.goto(BASE + `/rekening/${cc.id}`);
  await p.waitForSelector('[data-testid="card-details"]');
  ok(/Isi limit/.test(await p.locator('[data-testid="card-details"]').innerText()), "belum diisi: ada petunjuk");
  await p.click('[data-testid="card-edit"]');
  await p.fill("#cc-limit", "10000000");
  await p.fill("#cc-stmt", "25");
  await p.fill("#cc-due", "12");
  await p.fill("#cc-fee", "300000");
  await p.fill("#cc-rate", "2,25");
  await p.click('[data-testid="card-save"]');
  await p.waitForSelector('[data-testid="card-used"]');
  ok(/2\.500\.000/.test(await p.locator('[data-testid="card-used"]').innerText()), "terpakai 2.500.000 (dari saldo kartu)");
  ok(/7\.500\.000/.test(await p.locator('[data-testid="card-available"]').innerText()), "sisa limit 7.500.000");
  ok(/25%/.test(await p.locator('[data-testid="card-util"]').innerText()), "pemakaian 25%");
  ok((await p.locator('[role=progressbar]').first().getAttribute("aria-valuenow")) === "25", "bilah pemakaian 25");
  ok(/hari lagi/.test(await p.locator('[data-testid="card-due"]').innerText()), "jatuh tempo berikutnya dengan hitung mundur");

  // tidak memengaruhi saldo/kekayaan bersih
  ok(Number((await get("/api/net-worth")).net_worth) === nw0, "limit tidak mengubah kekayaan bersih");
  const saved = (await get(`/api/accounts/${cc.id}/card`)).card;
  ok(Number(saved.credit_limit) === 10000000 && saved.statement_day === 25 && saved.due_day === 12 && Number(saved.interest_rate_pct) === 2.25, "data tersimpan di server");

  // validasi: hanya kartu kredit, tanggal 1..31
  ok(!(await p.request.put(BASE + `/api/accounts/${bank.id}/card`, { data: { credit_limit: 1 }, headers: H })).ok(), "rekening bank menolak data kartu");
  ok((await p.request.put(BASE + `/api/accounts/${cc.id}/card`, { data: { due_day: 32 }, headers: H })).status() === 400, "tanggal 32 ditolak (400)");

  // cadangan memuat dan pemulihan mempertahankan
  const snap = await get("/api/backup");
  ok((snap.tables.credit_card_details ?? []).length === 1, "cadangan memuat data kartu");
  const rest = await p.request.post(BASE + "/api/backup/restore?confirm=replace", { data: snap, headers: { ...H, "content-type": "application/json" } });
  ok(rest.ok(), "pemulihan berhasil");
  const accs = (await get("/api/ref")).accounts;
  const cc2 = accs.find((a) => a.name === "Kartu BCA");
  ok(Number((await get(`/api/accounts/${cc2.id}/card`)).card?.credit_limit) === 10000000, "data kartu tetap ada setelah pemulihan");
  const sync = await get("/api/sync?since=0&limit=1000");
  ok(sync.changes.some((c) => c.table === "credit_card_details"), "sinkronisasi memuat data kartu");

  ok(errors.length === 0, "tanpa error halaman" + (errors.length ? ": " + errors.join("; ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
