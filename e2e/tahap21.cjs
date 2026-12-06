// E2E Tahap 21: template impor per bank (deteksi otomatis BCA, pilih manual, hasil baris benar).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

const BCA = [
  "Informasi Rekening - Mutasi Rekening", "No. Rekening : 1234567890", "Periode : 01/12/2025 - 31/01/2026",
  "Tanggal Transaksi,Keterangan,Cabang,Jumlah,", "'31/12,TRSF E-BANKING DB WARUNG KOPI,0000,\"50,000.00\",DB",
  "'02/01,GAJI JANUARI,0000,\"5,000,000.00\",CR", "Saldo Awal : 1,000,000.00",
].join("\n");

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "impor"); await p.fill("#email", `impor${stamp}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  await p.goto(BASE + "/impor");
  await p.setInputFiles("#im-file", { name: "bca.csv", mimeType: "text/csv", buffer: Buffer.from(BCA) });
  await p.waitForSelector('[data-testid="im-template"]', { timeout: 15000 });
  const sel = p.locator('[data-testid="im-template"]');
  ok(/BCA/.test(await sel.locator("option").first().innerText()), "BCA terdeteksi otomatis");
  await p.waitForSelector("text=GAJI JANUARI", { timeout: 15000 });
  const body = await p.locator("main").innerText();
  ok(/WARUNG KOPI/.test(body) && /GAJI JANUARI/.test(body), "dua transaksi terbaca");
  ok(!/Saldo Awal/.test(body), "baris ringkasan dilewati");
  ok(/2025/.test(body) && /2026/.test(body), "tahun diambil dari periode");

  await sel.selectOption("generic");
  await p.waitForTimeout(800);
  ok((await sel.inputValue()) === "generic", "bisa pindah ke format umum");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
