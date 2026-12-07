// E2E Tahap 27: halaman Rekening baru: total polos, pembagian Pocket (bukan aset tambahan), daftar rekening.
const { chromium } = require("playwright");
const crypto = require("crypto");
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
  await p.fill("#name", "rek"); await p.fill("#email", `rek${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  await p.goto(BASE + "/rekening");
  await p.waitForSelector('[data-testid="acc-total"]');
  ok((await p.locator('[data-testid="acc-pocket-split"]').count()) === 0, "tanpa Pocket: tidak ada rincian pembagian");

  const acc = await p.request.post(BASE + "/api/accounts", { data: { name: "Bank Uji", type: "bank", initial_balance: 10000000 }, headers: H });
  ok(acc.ok(), "rekening bank 10.000.000");
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const bank = ref.accounts.find((a) => a.name === "Bank Uji");
  ok((await p.request.post(BASE + "/api/pockets", { data: { account_id: bank.id, name: "Darurat", initial_amount: 3000000 }, headers: H })).ok(), "Pocket Darurat 3.000.000");
  ok((await p.request.post(BASE + "/api/pockets", { data: { account_id: bank.id, name: "Harian", initial_amount: 2000000 }, headers: H })).ok(), "Pocket Harian 2.000.000");

  await p.goto(BASE + "/rekening");
  await p.waitForSelector('[data-testid="acc-pocket-split"]', { timeout: 15000 });
  const total = await p.locator('[data-testid="acc-total"]').innerText();
  ok(/10\.000\.000/.test(total), "total saldo tetap 10.000.000 (Pocket bukan aset tambahan)");
  ok(/5\.000\.000/.test(total) && /Dialokasikan ke Pocket/.test(total), "dialokasikan ke Pocket 5.000.000");
  ok(/Belum dialokasikan/.test(total) && (total.match(/5\.000\.000/g) || []).length >= 2, "belum dialokasikan 5.000.000");
  ok(/bukan uang tambahan/.test(total), "catatan bahwa Pocket bukan uang tambahan");
  ok((await p.locator("[data-testid=acc-alloc-line]").count()) >= 1, "baris alokasi per rekening tetap ada");
  ok(!/gradient/.test(await p.locator('[data-testid="acc-total"]').getAttribute("class")), "tanpa kartu gradien");

  await p.click('[data-testid="hide-amounts"]');
  await p.waitForFunction(() => /Rp•••/.test(document.querySelector('[data-testid="acc-total"]')?.innerText ?? ""), null, { timeout: 15000 });
  ok(!/\d\.\d{3}/.test(await p.locator('[data-testid="acc-total"]').innerText()), "sembunyikan nominal menyamarkan ringkasan");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
