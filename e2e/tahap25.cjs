// E2E Tahap 25: dashboard baru: kekayaan bersih sebagai angka utama, posisi keuangan, sembunyikan nominal.
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "dasbor"); await p.fill("#email", `dasbor${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = ref.accounts[0], ex = ref.categories.find((c) => c.kind === "expense"), inc = ref.categories.find((c) => c.kind === "income");
  const post = (d) => p.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), occurred_at: new Date().toISOString(), account_id: acc.id, ...d }, headers: H });
  ok((await post({ kind: "income", amount: 2000000, category_id: inc.id })).ok(), "pemasukan 2.000.000");
  ok((await post({ kind: "expense", amount: 300000, category_id: ex.id })).ok(), "pengeluaran 300.000");
  ok((await post({ kind: "debt_payable", person_name: "Andi", amount: 500000 })).ok(), "utang 500.000");

  await p.goto(BASE + "/dashboard");
  await p.waitForSelector('[data-testid="net-worth"]');
  await p.waitForFunction(() => /1\.700\.000/.test(document.querySelector('[data-testid="net-worth"]').innerText), null, { timeout: 15000 });
  const hero = await p.locator('[data-testid="net-worth"]').innerText();
  ok(/Kekayaan bersih/.test(hero) && /1\.700\.000/.test(hero), "angka utama: kekayaan bersih Rp1.700.000");
  ok(/Aset Rp2\.200\.000/.test(hero) && /Kewajiban Rp500\.000/.test(hero), "rincian aset 2.200.000 dan kewajiban 500.000");
  ok(/\+Rp2\.000\.000/.test(hero) && /−Rp300\.000/.test(hero), "pemasukan dan pengeluaran bertanda +/−");
  const main = await p.locator("main").innerText();
  ok(/Posisi keuangan/.test(main) && /Total saldo semua rekening/.test(main) && /Utang aktif/.test(main), "daftar posisi keuangan tampil");

  await p.click('[data-testid="hide-amounts"]');
  await p.waitForFunction(() => /Rp•••/.test(document.querySelector('[data-testid="net-worth"]')?.innerText ?? ""), null, { timeout: 15000 });
  const masked = await p.locator('[data-testid="net-worth"]').innerText();
  ok(!/\d\.\d{3}/.test(masked), "sembunyikan nominal menyamarkan kekayaan bersih dan rincian");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
