// Uji foto struk sungguhan: node e2e/bench-real.cjs file1.jpg file2.jpg  (OCR_DEBUG=2 untuk teks mentah)
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  if (process.env.OCR_DEBUG) await page.exposeFunction("__sftOcrLog", (m) => console.log("   [ocr]", m.pass, "conf", m.conf, "total", m.total, m.check, process.env.OCR_DEBUG === "2" ? "\n" + m.text : ""));
  await page.goto(BASE + "/register");
  await page.fill("#name", "Real"); await page.fill("#email", `real${Date.now()}@example.com`); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]"); await page.waitForURL("**/dashboard");
  await page.request.post(BASE + "/api/accounts", { data: { name: "Tunai", type: "cash", initial_balance: 1000000 }, headers: { origin: BASE } });
  for (const f of process.argv.slice(2)) {
    await page.goto(BASE + "/dashboard");
    await page.click('button[aria-label="Catat transaksi"]'); await page.click("text=Foto struk");
    const t0 = Date.now();
    await page.setInputFiles("input[type=file]:not([capture])", f);
    await page.waitForSelector("text=Periksa hasil scan", { timeout: 200000 });
    const amt = await page.locator("[role=dialog] input[inputmode=numeric]").first().inputValue();
    const desc = await page.locator("[role=dialog] input[maxlength='200']").first().inputValue().catch(() => "-");
    console.log(`${f.split("/").pop()} → nominal ${amt} | ${desc} | ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
