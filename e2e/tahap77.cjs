// E2E Tahap 77: multi-mata uang tahap 1 — rekening USD, pengeluaran dengan kurs beku, transfer IDR→USD, saldo asli vs dasar, UI.
const { chromium, devices } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "fxuser"); await p.fill("#email", `fx${stamp}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();
  const ref = async () => get("/api/ref");
  const acc = async (name) => (await ref()).accounts.find((a) => a.name === name);

  ok((await post("/api/accounts", { name: "Wise USD", type: "bank", currency: "USD", initial_balance: 100 })).status() === 400, "rekening asing tanpa kurs ditolak");
  ok((await post("/api/accounts", { name: "Wise USD", type: "bank", currency: "USD", fx_rate: 16000, initial_balance: 100 })).ok(), "rekening USD dibuat (100 USD @16.000)");
  ok((await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 })).ok(), "rekening IDR dibuat");
  let usd = await acc("Wise USD");
  ok(usd.currency === "USD" && Number(usd.balance_native) === 100 && Number(usd.balance) === 1600000, "saldo asli 100 USD, saldo dasar Rp1.600.000");
  const idr = await acc("BCA");
  ok(!idr.currency && idr.balance_native == null, "rekening IDR tanpa mata uang asing");

  const cat = (await ref()).categories.find((c) => c.kind === "expense");
  const entry = (o) => ({ client_ref: crypto.randomUUID(), kind: "expense", category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual", ...o });
  ok((await post("/api/entries", entry({ account_id: usd.id, amount: 12.5 }))).status() === 400, "pengeluaran rekening asing tanpa kurs ditolak");
  ok((await post("/api/entries", entry({ account_id: usd.id, amount: 12.5, fx_rate: 16500 }))).ok(), "pengeluaran 12,50 USD @16.500");
  usd = await acc("Wise USD");
  ok(Number(usd.balance_native) === 87.5, "saldo asli = 87,50 USD");
  ok(Number(usd.balance) === 1600000 - 206250, "saldo dasar berkurang Rp206.250 (12,5 × 16.500)");

  // transfer IDR -> USD: Rp1.700.000 menjadi 100 USD (kurs implisit 17.000)
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", account_id: (await acc("BCA")).id, to_account_id: usd.id, amount: 1700000, occurred_at: new Date().toISOString(), source: "manual" })).status() === 400, "transfer ke rekening asing tanpa nominal diterima ditolak");
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", account_id: (await acc("BCA")).id, to_account_id: usd.id, amount: 1700000, to_amount: 100, occurred_at: new Date().toISOString(), source: "manual" })).ok(), "transfer Rp1.700.000 → 100 USD");
  usd = await acc("Wise USD");
  ok(Number(usd.balance_native) === 187.5, "saldo asli setelah transfer = 187,50 USD");
  ok(Number(usd.balance) === 1600000 - 206250 + 1700000, "saldo dasar bertambah Rp1.700.000");
  ok(Number((await acc("BCA")).balance) === 3300000, "rekening IDR berkurang Rp1.700.000");

  // transfer USD -> IDR: 50 USD @17.200 = Rp860.000
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", account_id: usd.id, to_account_id: (await acc("BCA")).id, amount: 50, fx_rate: 17200, occurred_at: new Date().toISOString(), source: "manual" })).ok(), "transfer 50 USD @17.200 ke rekening IDR");
  usd = await acc("Wise USD");
  ok(Number(usd.balance_native) === 137.5, "saldo asli = 137,50 USD");
  ok(Number((await acc("BCA")).balance) === 3300000 + 860000, "rekening IDR bertambah Rp860.000");

  // riwayat memuat nominal asli + kurs beku; ringkasan pengeluaran tetap dalam Rp (transfer bukan pengeluaran)
  const txs = (await get("/api/transactions?kind=expense")).rows;
  const fx = txs.find((r) => r.fx_currency === "USD");
  ok(fx && Number(fx.fx_amount) === 12.5 && Number(fx.fx_rate) === 16500 && Number(fx.amount) === 206250, "riwayat: 12,50 USD @16.500, nilai dasar Rp206.250");
  ok((await get("/api/net-worth")) !== null, "kekayaan bersih tetap bisa dihitung");

  // UI
  await p.goto(BASE + "/rekening");
  await p.waitForSelector('[data-testid="acc-native"]', { timeout: 15000 });
  ok(/USD/.test(await p.locator('[data-testid="acc-native"]').first().innerText()), "UI: saldo rekening menampilkan USD");
  await p.goto(BASE + "/transaksi");
  await p.waitForSelector('[data-testid="tx-fx-cell"]', { timeout: 15000 });
  ok(/USD/.test(await p.locator('[data-testid="tx-fx-cell"]').first().innerText()), "UI: riwayat menampilkan nominal USD");
  // saran kurs (Frankfurter): bisa berisi angka atau null bila sumber tidak terjangkau/tidak mencakup; mata uang tak dikenal ditolak
  const sg = await p.request.get(BASE + "/api/fx/rate?currency=USD");
  const sgj = await sg.json();
  ok(sg.ok() && (sgj.rate === null || (typeof sgj.rate === "number" && sgj.rate > 0)), "saran kurs USD: angka positif atau null (sumber tidak terjangkau)");
  ok((await p.request.get(BASE + "/api/fx/rate?currency=XXX")).status() === 400, "saran kurs: mata uang tak dikenal ditolak");
  // form pencatatan (tombol + hanya ada di tampilan HP): pakai sesi yang sama di konteks HP
  const mctx = await browser.newContext({ ...devices["Pixel 7"], storageState: await ctx.storageState() });
  const m = await mctx.newPage();
  await m.goto(BASE + "/transaksi");
  await m.locator('button[aria-label="Catat transaksi"]').first().click();
  await m.click("text=Ketik transaksi");
  await m.waitForSelector("#account", { timeout: 15000 });
  await m.selectOption("#account", { label: "Wise USD" });
  await m.waitForSelector('[data-testid="fx-block"]', { timeout: 10000 });
  ok(true, "UI: form transaksi menampilkan nominal USD + kurs untuk rekening asing");
  await m.fill("#fx-amount", "10"); await m.fill("#fx-rate", "16.500");
  ok(/165\.000/.test(await m.locator('[data-testid="fx-preview"]').innerText()), "UI: pratinjau nilai Rupiah = Rp165.000");
  await m.waitForSelector('[data-testid="fx-suggest"], [data-testid="fx-suggest-none"]', { timeout: 15000 });
  ok(true, "UI: saran kurs (atau keterangan tidak tersedia) tampil di form transaksi");
  if (await m.locator('[data-testid="fx-suggest-use"]').count()) {
    await m.click('[data-testid="fx-suggest-use"]');
    ok((await m.inputValue("#fx-rate")).length > 0, "UI: tombol Pakai saran mengisi kolom kurs");
  }
  // form rekening: pilih mata uang asing, isi kurs + saldo awal desimal
  await p.goto(BASE + "/rekening");
  await p.getByRole("button", { name: /Tambah/ }).first().click();
  await p.fill("#ac-name", "Dompet EUR");
  await p.selectOption("#ac-currency", "EUR");
  await p.waitForSelector("#ac-rate", { timeout: 10000 });
  await p.fill("#ac-initial-fx", "50,5"); await p.fill("#ac-rate", "17.500");
  await p.getByRole("button", { name: "Simpan" }).click();
  await p.waitForSelector("text=Dompet EUR", { timeout: 15000 });
  const eur = await acc("Dompet EUR");
  ok(eur && eur.currency === "EUR" && Number(eur.balance_native) === 50.5 && Number(eur.balance) === 883750, "UI: rekening EUR dibuat (50,5 EUR @17.500 = Rp883.750)");
  await browser.close();
})();
