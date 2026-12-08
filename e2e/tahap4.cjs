const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const crypto = require("node:crypto");
const BASE = "http://localhost:3000";
const email = `uji4${Date.now()}@test.local`;
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const rp = (s) => s.replace(/\s/g, "");
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/404|400|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const main = async () => rp(await page.locator("main").innerText());
  const noOverflow = async (name) => {
    const o = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok(!o, `tanpa horizontal scroll: ${name}`);
  };

  await page.goto(BASE + "/register");
  await page.fill("#name", "Dewi"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  // data awal lewat API (sesi cookie yang sama)
  const post = async (path, data) => { const r = await page.request.post(BASE + path, { data }); if (!r.ok()) throw new Error(path + " " + (await r.text())); return r.json(); };
  const ref = await (await page.request.get(BASE + "/api/ref")).json();
  const cash = ref.accounts[0];
  const cat = (n) => ref.categories.find((c) => c.name === n).id;
  const entry = (kind, amount, category) => post("/api/entries", { client_ref: crypto.randomUUID(), kind, amount, account_id: cash.id, category_id: category, occurred_at: new Date().toISOString() });
  await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 });
  await entry("income", 8000000, cat("Gaji"));
  await entry("expense", 450000, cat("Makanan & Minuman"));
  await entry("expense", 150000, cat("Transportasi"));

  // ---------- Anggaran
  await page.goto(BASE + "/anggaran");
  await page.waitForSelector("text=Belum ada anggaran bulan ini");
  await page.click('button:has-text("Buat anggaran")');
  await page.selectOption("#bg-cat", { label: "Makanan & Minuman" });
  await page.fill("#bg-amount", "500000");
  await page.click('[role=dialog] button:has-text("Simpan")');
  await page.waitForSelector("text=Hampir habis");
  let t = await main();
  ok(t.includes("90%") && t.includes("Sisa" + "Rp50.000"), "anggaran Makanan: terpakai 90%, sisa Rp50.000, status hampir habis");
  ok(t.toLowerCase().includes("pengeluarantanpaanggaran") && t.includes("Transportasi"), "pengeluaran tanpa anggaran (Transportasi) dilaporkan terpisah");
  await page.screenshot({ path: `${SHOTS}/t4-anggaran.png` });
  await noOverflow("/anggaran");

  await entry("expense", 100000, cat("Makanan & Minuman"));
  await page.reload();
  await page.waitForSelector("text=Melebihi");
  t = await main();
  ok(t.includes("MelebihiRp50.000"), "setelah pengeluaran tambahan: melebihi anggaran Rp50.000");

  // ---------- Tabungan
  await page.goto(BASE + "/rekening");
  await page.waitForSelector("a:has-text('BCA')");
  const before = (await main()).match(/Totalsaldo\(\d+rekeningaktif\)(Rp[\d.]+)/)?.[1];
  await page.goto(BASE + "/tabungan");
  await page.waitForSelector("text=Belum ada target tabungan");
  await page.click('button:has-text("Buat target")');
  await page.fill("#sg-name", "Dana Darurat");
  await page.fill("#sg-target", "3000000");
  await page.click('[role=dialog] button:has-text("Simpan")');
  await page.waitForSelector("li:has-text('Dana Darurat')");
  await page.click("li:has-text('Dana Darurat') button");
  await page.fill("#mv-amount", "1000000");
  await page.click('button:has-text("Simpan setoran")');
  await page.waitForSelector("text=Setoran tercatat");
  await page.waitForTimeout(500);
  const dlg = rp(await page.locator("[role=dialog]").first().innerText());
  ok(dlg.includes("Terkumpul") && dlg.includes("Rp1.000.000"), "setoran Rp1.000.000 tercatat di target");
  await page.click('[role=tab]:has-text("Tarik")');
  await page.fill("#mv-amount", "2000000");
  await page.click('button:has-text("Simpan penarikan")');
  await page.waitForSelector("text=melebihi dana terkumpul");
  ok(true, "penarikan melebihi dana terkumpul ditolak");
  await page.screenshot({ path: `${SHOTS}/t4-tabungan.png` });
  await page.keyboard.press("Escape");
  t = await main();
  ok(t.includes("33%"), "progres target 33%");
  await noOverflow("/tabungan");

  await page.goto(BASE + "/rekening");
  await page.waitForSelector("a:has-text('BCA')");
  const after = (await main()).match(/Totalsaldo\(\d+rekeningaktif\)(Rp[\d.]+)/)?.[1];
  ok(before && before === after, `setoran tabungan tidak mengubah total saldo (${before} → ${after})`);

  // ---------- AI Assistant
  await page.goto(BASE + "/asisten");
  await page.waitForSelector("text=Analisis otomatis bulan ini");
  await page.waitForSelector("li:has-text('Anggaran Makanan')");
  t = await main();
  ok(t.includes("AnggaranMakanan&Minumanterlampaui"), "analisis: anggaran Makanan & Minuman terlampaui");
  ok(t.includes("Tanya-jawabbebasbelumaktif"), "tanya-jawab AI dinonaktifkan jelas bila pengguna belum punya kunci Gemini (BYOK)");
  const r = await page.request.post(BASE + "/api/ai/ask", { data: { question: "halo" } });
  ok(r.status() === 501, "API tanya AI mengembalikan 501 tanpa kunci (bukan jawaban palsu)");
  await page.screenshot({ path: `${SHOTS}/t4-asisten.png`, fullPage: true });
  await noOverflow("/asisten");

  // desktop
  const d = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await d.newPage();
  await dp.goto(BASE + "/login");
  await dp.fill("#email", email); await dp.fill("#password", "rahasia123");
  await dp.click("button[type=submit]");
  await dp.waitForURL("**/dashboard");
  for (const p of ["/anggaran", "/tabungan", "/asisten"]) {
    await dp.goto(BASE + p);
    await dp.waitForTimeout(900);
    const o = await dp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok(!o, `desktop tanpa horizontal scroll: ${p}`);
  }

  console.log("Error browser:", errors.length ? errors : "tidak ada");
  if (errors.length) process.exitCode = 1;
  await browser.close();
})();
