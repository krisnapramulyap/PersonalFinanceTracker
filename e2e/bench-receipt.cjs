// Pengukuran akurasi pembacaan foto struk lewat UI sungguhan (OCR di browser). Server harus berjalan di :3000.
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const { CASES, html } = require("./lib/receipts.cjs");
const BASE = "http://localhost:3000";
const DIR = process.env.SHOTS_DIR || "/tmp";
const email = `bench${Date.now()}@example.com`;
(async () => {
  const browser = await chromium.launch();
  const gen = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  if (process.env.OCR_DEBUG) await page.exposeFunction("__sftOcrLog", (m) => console.log("   [ocr]", m.pass, "conf", m.conf, "total", m.total, m.check, process.env.OCR_DEBUG === "2" ? "\n" + m.text : ""));
  await page.goto(BASE + "/register");
  await page.fill("#name", "Bench"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.request.post(BASE + "/api/accounts", { data: { name: "Tunai", type: "cash", initial_balance: 1000000 }, headers: { origin: BASE } });
  let totalOk = 0, merchOk = 0;
  for (const c of CASES.filter((x) => !process.env.ONLY || x.id === process.env.ONLY)) {
    await gen.setContent(html(c));
    const file = `${DIR}/bench-${c.id}.jpg`;
    await gen.locator(".s").screenshot({ path: file, type: "jpeg", quality: c.quality });
    await page.goto(BASE + "/dashboard");
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Foto struk");
    const t0 = Date.now();
    await page.setInputFiles("input[type=file]:not([capture])", file);
    let amt = "-", desc = "-";
    try {
      await page.waitForSelector("text=Periksa hasil scan", { timeout: 150000 });
      amt = await page.locator("[role=dialog] input[inputmode=numeric]").first().inputValue();
      desc = await page.locator("[role=dialog] input[maxlength='200']").first().inputValue().catch(() => "-");
    } catch { /* gagal baca */ }
    const okT = amt.replace(/\D/g, "") === String(c.total);
    const okM = new RegExp(c.merchant.split(" ")[0], "i").test(desc);
    totalOk += okT; merchOk += okM;
    console.log(`${okT ? "OK   " : "SALAH"} total ${String(c.total).padStart(7)} → ${amt.padStart(9)} | toko ${okM ? "OK" : "salah"} (${desc.slice(0, 28)}) | ${((Date.now() - t0) / 1000).toFixed(1)}s | ${c.id}`);
  }
  console.log(`HASIL: total benar ${totalOk}/${CASES.length}, toko benar ${merchOk}/${CASES.length}`);
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
