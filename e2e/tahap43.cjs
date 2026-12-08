// E2E Tahap 43: pratinjau dampak keuangan + peringatan duplikat di layar periksa (input teks/suara/foto).
const { chromium, devices } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/register");
  await page.fill("#name", "Dampak"); await page.fill("#email", `dampak${Date.now()}@example.com`); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await page.keyboard.press("Escape");
  await page.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const acc = await (await page.request.post(BASE + "/api/accounts", { data: { name: "Dompet", type: "cash", initial_balance: 100000 }, headers: H })).json();
  await page.request.post(BASE + "/api/accounts", { data: { name: "Bank X", type: "bank", initial_balance: 0 }, headers: H });

  async function analyse(sentence) {
    await page.goto(BASE + "/dashboard");
    await page.waitForSelector("text=Total saldo semua rekening");
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Suara / kalimat");
    await page.fill('textarea[aria-label="Kalimat transaksi"]', sentence);
    await page.click('button:has-text("Proses")');
    await page.waitForSelector("text=Periksa sebelum disimpan");
    await page.waitForSelector('[data-testid="draft-impact"]');
  }

  // 1) dampak: pengeluaran 30.000 dari Dompet (100.000) → 70.000, masuk laporan
  await analyse("beli kopi 30.000 pakai dompet");
  const imp = await page.locator('[data-testid="draft-impact"]').first().innerText();
  ok(/Dompet/.test(imp) && /100\.000/.test(imp) && /70\.000/.test(imp), "pratinjau menampilkan saldo sebelum → sesudah");
  ok(/pengeluaran di laporan/i.test(imp), "dinyatakan dihitung sebagai pengeluaran");
  ok((await page.locator('[data-testid="dup-warning"]').count()) === 0, "belum ada peringatan duplikat");

  // simpan, lalu input yang sama lagi → peringatan duplikat memblokir simpan sampai dikonfirmasi
  await page.click('[role=dialog] button:has-text("Simpan")');
  await page.waitForSelector("text=transaksi tersimpan", { timeout: 15000 }).catch(() => {});
  await analyse("beli kopi 30.000 pakai dompet");
  await page.waitForSelector('[data-testid="dup-warning"]', { timeout: 15000 }).then(() => ok(true, "peringatan duplikat muncul untuk input kembar"), () => ok(false, "peringatan duplikat tidak muncul"));
  const saveBtn = page.locator('[role=dialog] button:has-text("Simpan")').last();
  ok(await saveBtn.isDisabled(), "tombol simpan nonaktif sebelum duplikat dikonfirmasi");
  await page.check('[data-testid="dup-ok"]');
  ok(!(await saveBtn.isDisabled()), "tombol simpan aktif setelah dikonfirmasi terpisah");

  // 2) overdraft: 500.000 dari Dompet bersaldo < itu → peringatan saldo negatif
  await analyse("beli laptop 500.000 pakai dompet");
  ok((await page.locator('[data-testid="imp-overdraft"]').count()) === 1, "peringatan saldo akan negatif");

  // 3) transfer: bukan pemasukan/pengeluaran, dua akun
  await analyse("transfer 20.000 dari dompet ke bank x");
  const t = await page.locator('[data-testid="draft-impact"]').first().innerText();
  ok(/Dompet/.test(t) && /Bank X/.test(t) && /bukan pemasukan atau pengeluaran/i.test(t), "transfer: dua akun & bukan laporan");

  ok(errors.length === 0, "tanpa error halaman" + (errors.length ? ": " + errors.join("; ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
