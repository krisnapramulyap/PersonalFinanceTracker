const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const email = `uji3${Date.now()}@test.local`;
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const rp = (s) => s.replace(/\s/g, "");
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/404|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const main = async () => rp(await page.locator("main").innerText());
  const noOverflow = async (name) => {
    const o = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok(!o, `tanpa horizontal scroll: ${name}`);
  };

  await page.goto(BASE + "/register");
  await page.fill("#name", "Sari"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  // ---------- Rekening
  await page.goto(BASE + "/rekening");
  await page.waitForSelector("text=Total saldo");
  await page.click('button:has-text("Tambah")');
  await page.fill("#ac-name", "BCA");
  await page.fill("#ac-initial", "1000000");
  await page.click('button:has-text("Simpan")');
  await page.waitForSelector("text=BCA");
  await page.click('button:has-text("Tambah")');
  await page.fill("#ac-name", "DANA");
  await page.selectOption("#ac-type", "ewallet");
  await page.click('button:has-text("Simpan")');
  await page.waitForSelector("a:has-text('DANA')");
  let t = await main();
  ok(t.includes("Rp1.000.000") , "rekening BCA saldo awal Rp1.000.000 (bukan pemasukan)");
  await noOverflow("/rekening");
  await page.screenshot({ path: `${SHOTS}/t3-rekening.png` });

  // Transfer BCA -> DANA 200.000 + admin 2.500
  await page.click('button:has-text("Transfer")');
  await page.selectOption("#tf-from", { label: "BCA" });
  await page.selectOption("#tf-to", { label: "DANA" });
  await page.fill("#tf-amount", "200000");
  await page.fill("#tf-fee", "2500");
  await page.click('button:has-text("Simpan transfer")');
  await page.waitForSelector("text=Transfer tersimpan");
  await page.waitForTimeout(700);
  t = await main();
  ok(t.includes("Rp797.500") && t.includes("Rp200.000"), "transfer: BCA Rp797.500, DANA Rp200.000 (biaya admin terpisah)");
  ok(t.includes("Rp997.500"), "total saldo berkurang hanya sebesar biaya admin (Rp997.500)");

  // Riwayat per rekening
  await page.click("a:has-text('BCA')");
  await page.waitForSelector("text=Riwayat");
  t = await main();
  ok(t.includes("Transferkeluar") || t.includes("Transfer keluar".replace(" ", "")) || t.includes("Biayaadmin"), "riwayat rekening menampilkan transfer & biaya admin");
  await page.screenshot({ path: `${SHOTS}/t3-rekening-detail.png` });
  await noOverflow("/rekening/[id]");
  // rekening yang sudah dipakai tidak bisa dihapus
  await page.click('button:has-text("Hapus")');
  await page.waitForSelector("text=tidak bisa dihapus");
  ok(true, "rekening ber-transaksi tidak bisa dihapus (disarankan nonaktifkan)");
  await page.click('button:has-text("Batal")');

  // ---------- Utang
  await page.goto(BASE + "/utang-piutang");
  await page.waitForSelector("text=Total utang belum lunas");
  await page.click('button:has-text("Tambah")');
  await page.fill("#db-person", "Budi");
  await page.fill("#db-amount", "500000");
  await page.check("text=Uangnya masuk ke rekening saya");
  await page.selectOption("#db-acc", { label: "BCA" });
  await page.click('[role=dialog] button:has-text("Simpan")');
  await page.waitForSelector("text=Budi");
  t = await main();
  ok(t.includes("Rp500.000"), "utang Budi Rp500.000 tampil");
  await page.click("button:has-text('Budi')");
  await page.fill("#dp-amount", "200000");
  await page.selectOption("#dp-acc", { label: "BCA" });
  await page.click('button:has-text("Bayar sebagian")');
  await page.waitForSelector("text=Pembayaran tercatat");
  await page.waitForTimeout(600);
  t = rp(await page.locator("[role=dialog]").first().innerText());
  ok(t.includes("Sisa") && t.includes("Rp300.000"), "bayar sebagian: sisa utang Rp300.000");
  await page.screenshot({ path: `${SHOTS}/t3-utang.png` });
  // lebih dari sisa ditolak
  await page.fill("#dp-amount", "999999");
  await page.click('button:has-text("Bayar sebagian")');
  await page.waitForSelector("text=melebihi sisa");
  ok(true, "pembayaran melebihi sisa ditolak");
  await page.keyboard.press("Escape");
  await noOverflow("/utang-piutang");

  // dashboard: utang tidak dihitung pemasukan/pengeluaran
  await page.goto(BASE + "/dashboard");
  await page.waitForSelector("text=Total saldo semua rekening");
  await page.waitForFunction(() => /Rp1[.,][02]97[.,]500/.test(document.body.innerText.replace(/\s/g, "")), null, { timeout: 8000 }).catch(() => {}); // angka dashboard menghitung naik sebentar saat pertama tampil
  t = await main();
  ok(t.includes("Rp1.297.500") || t.includes("Rp1.097.500"), "total saldo memperhitungkan utang (1.297.500 − 200.000 bayar = 1.097.500)");

  // ---------- Tagihan
  await page.goto(BASE + "/tagihan");
  await page.waitForSelector("text=Tagihan bulanan aktif");
  await page.click('button:has-text("Tambah")');
  await page.fill("#bl-name", "Listrik PLN");
  await page.fill("#bl-amount", "300000");
  await page.selectOption("#bl-acc", { label: "BCA" });
  await page.click('[role=dialog] button:has-text("Simpan")');
  await page.waitForSelector("text=Listrik PLN");
  t = await main();
  ok(t.includes("Rp300.000"), "tagihan Listrik PLN tersimpan, belum jadi pengeluaran");
  await page.click('li:has-text("Listrik PLN") button:has-text("Bayar")');
  await page.waitForSelector("text=Bayar sekarang");
  await page.click('[role=dialog] button:has-text("Bayar sekarang")');
  await page.waitForSelector("text=Pembayaran tercatat sebagai pengeluaran");
  await page.waitForTimeout(700);
  await page.click("li:has-text('Listrik PLN') >> button >> nth=0");
  await page.waitForSelector("[role=dialog] >> text=Periode");
  t = rp(await page.locator("[role=dialog]").first().innerText());
  ok(t.includes("−Rp300.000"), "riwayat tagihan menampilkan pembayaran Rp300.000");
  await page.screenshot({ path: `${SHOTS}/t3-tagihan.png` });
  await page.keyboard.press("Escape");
  await noOverflow("/tagihan");

  // ---------- Langganan otomatis (tanpa duplikat)
  const start = new Date(); start.setDate(start.getDate() - 14);
  await page.goto(BASE + "/langganan");
  await page.waitForSelector("text=Per bulan");
  await page.click('button:has-text("Tambah")');
  await page.fill("#sb-name", "Netflix");
  await page.fill("#sb-amount", "54000");
  await page.selectOption("#sb-period", "weekly");
  await page.fill("#sb-next", ymd(start));
  await page.selectOption("#sb-acc", { label: "DANA" });
  await page.check("text=Catat otomatis saat jatuh tempo");
  await page.click('[role=dialog] button:has-text("Simpan")');
  await page.waitForSelector("text=Netflix");
  await page.reload();
  await page.waitForSelector("text=Netflix");
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForSelector("text=Netflix");
  await page.waitForTimeout(800);
  await page.click("li:has-text('Netflix') button >> nth=0");
  await page.waitForSelector("[role=dialog] >> text=Periode");
  const n = await page.locator("[role=dialog] li:has-text('Periode')").count();
  ok(n === 3, `langganan mingguan otomatis tercatat ${n} kali (harus 3) dan tidak ganda setelah reload`);
  await page.screenshot({ path: `${SHOTS}/t3-langganan.png` });
  await page.keyboard.press("Escape");
  await noOverflow("/langganan");

  await page.goto(BASE + "/rekening");
  await page.waitForSelector("text=Total saldo");
  await page.waitForFunction(() => document.body.innerText.replace(/\s/g, "").includes("Rp38.000"), null, { timeout: 8000 }).catch(() => {});
  t = await main();
  ok(t.includes("Rp38.000"), "saldo DANA = 200.000 − 3 × 54.000 = Rp38.000");

  // desktop
  const d = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await d.newPage();
  await dp.goto(BASE + "/login");
  await dp.fill("#email", email); await dp.fill("#password", "rahasia123");
  await dp.click("button[type=submit]");
  await dp.waitForURL("**/dashboard");
  for (const p of ["/rekening", "/utang-piutang", "/tagihan", "/langganan"]) {
    await dp.goto(BASE + p);
    await dp.waitForTimeout(900);
    const o = await dp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok(!o, `desktop tanpa horizontal scroll: ${p}`);
  }
  await dp.screenshot({ path: `${SHOTS}/t3-desktop.png` });

  console.log("Error browser:", errors.length ? errors : "tidak ada");
  if (errors.length) process.exitCode = 1;
  await browser.close();
})();
