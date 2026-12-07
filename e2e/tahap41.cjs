// E2E Tahap 41: Sesuaikan saldo: koreksi saldo awal; bukan pemasukan/pengeluaran; kekayaan bersih ikut benar.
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
  await p.fill("#name", "adj"); await p.fill("#email", `adj${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  ok((await post("/api/accounts", { name: "Bank Adj", type: "bank", initial_balance: 1000000 })).ok(), "rekening 1.000.000");
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = ref.accounts.find((a) => a.name === "Bank Adj");
  ok((await post("/api/pockets", { account_id: acc.id, name: "Darurat", initial_amount: 600000 })).ok(), "Pocket 600.000");

  await p.goto(BASE + `/rekening/${acc.id}`);
  await p.click('[data-testid="adjust-open"]');
  await p.waitForSelector('[data-testid="adjust-form"]');
  await p.fill("#adj-actual", "1250000");
  ok(/\+Rp\s?250\.000/.test(await p.locator('[data-testid="adjust-diff"]').innerText()), "selisih +250.000 ditampilkan");
  await p.click('[data-testid="adjust-save"]');
  await p.waitForFunction(() => !document.querySelector('[data-testid="adjust-form"]'), null, { timeout: 15000 });

  const a2 = (await (await p.request.get(BASE + "/api/ref")).json()).accounts.find((a) => a.id === acc.id);
  ok(Number(a2.balance) === 1250000, "saldo menjadi 1.250.000");
  ok(Number(a2.initial_balance) === 1250000, "selisih dicatat di saldo awal");
  ok(Number(a2.pockets_total) === 600000, "alokasi Pocket tidak berubah");
  const tx = await (await p.request.get(BASE + "/api/transactions")).json();
  ok(tx.total === 0, "tidak ada transaksi pemasukan/pengeluaran dibuat");
  const nw = await (await p.request.get(BASE + "/api/net-worth")).json();
  ok(Number(nw.net_worth) === 1250000, "kekayaan bersih 1.250.000");

  // di bawah total Pocket: peringatan, tidak diblokir
  await p.reload();
  await p.click('[data-testid="adjust-open"]');
  await p.fill("#adj-actual", "400000");
  await p.waitForFunction(() => /melebihi saldo/.test(document.querySelector('[data-testid="adjust-form"]')?.innerText ?? ""));
  ok(true, "peringatan alokasi Pocket melebihi saldo");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
