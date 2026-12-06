const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const email = `uji${Date.now()}@test.local`;
const rp = (s) => s.replace(/\s/g, "");
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], permissions: [] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/ERR_INTERNET_DISCONNECTED|Failed to fetch RSC payload/.test(m.text()) && errors.push("console: " + m.text()));

  // Daftar
  await page.goto(BASE + "/register");
  await page.fill("#name", "Budi");
  await page.fill("#email", email);
  await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard", { timeout: 15000 });
  console.log("OK daftar & masuk dashboard");
  await page.waitForSelector("text=Total saldo semua rekening");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/m-dashboard-empty.png" });

  // Catat pemasukan lewat tombol +
  async function add(tabLabel, amount, catName, desc) {
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Ketik transaksi");
    await page.click(`[role=tab]:has-text("${tabLabel}")`);
    await page.fill("#amount", String(amount));
    if (catName) await page.click(`button:has-text("${catName}")`);
    if (desc) await page.fill("#desc", desc);
    await page.click('button:has-text("Simpan")');
    await page.waitForSelector("text=Transaksi tersimpan", { timeout: 8000 });
    await page.waitForSelector('[role=dialog]', { state: "detached" });
  }
  await add("Pemasukan", 7000000, "Gaji", "Gaji Desember");
  await add("Pengeluaran", 20000, "Makanan", "Nasi goreng");
  await page.waitForTimeout(800);
  const text = rp(await page.locator("main").innerText());
  console.log(text.includes("Rp6.980.000") ? "OK saldo dashboard Rp6.980.000" : "GAGAL saldo: " + text.slice(0, 200));
  console.log(text.includes("Rp7.000.000") && text.includes("Rp20.000") ? "OK pemasukan/pengeluaran tampil" : "GAGAL ringkasan");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/m-dashboard.png", fullPage: true });

  // Tidak ada scroll horizontal di HP
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  console.log(overflow ? "GAGAL: ada horizontal scroll" : "OK tidak ada horizontal scroll (Pixel 7)");

  // Offline: catat transaksi, lalu online -> sinkron
  await page.reload();
  await page.waitForSelector("text=Total saldo semua rekening");
  await ctx.setOffline(true);
  await page.waitForSelector("text=Offline", { timeout: 5000 });
  await page.click('button[aria-label="Catat transaksi"]');
  await page.click("text=Ketik transaksi");
  await page.fill("#amount", "35000");
  await page.click('button:has-text("Transportasi")');
  await page.fill("#desc", "Bensin offline");
  await page.click('button:has-text("Simpan")');
  await page.waitForSelector("text=Tersimpan di perangkat", { timeout: 8000 });
  console.log("OK transaksi offline masuk antrean");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/m-offline.png" });
  await ctx.setOffline(false);
  await page.waitForSelector("text=berhasil disinkronkan", { timeout: 15000 });
  await page.waitForTimeout(800);
  const after = rp(await page.locator("main").innerText());
  console.log(after.includes("Rp6.945.000") ? "OK sinkron: saldo Rp6.945.000, tanpa duplikat" : "GAGAL sinkron: " + after.slice(0, 160));

  // Service worker & manifest
  const sw = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  const man = await (await page.request.get(BASE + "/manifest.webmanifest")).json();
  console.log(sw ? "OK service worker terdaftar" : "GAGAL service worker", man.display === "standalone" ? "OK manifest standalone" : "GAGAL manifest");

  // Desktop & tablet screenshot
  for (const [name, vp] of [["desktop", { width: 1280, height: 800 }], ["tablet", { width: 820, height: 1100 }]]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `"+(process.env.SHOTS_DIR||"/tmp")+"/${name}.png`, fullPage: true });
    const o = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    console.log(o ? `GAGAL horizontal scroll ${name}` : `OK tanpa horizontal scroll ${name}`);
  }
  console.log("Error browser:", errors.length ? errors : "tidak ada");
  await browser.close();
})().catch((e) => { console.error("GAGAL:", e.message); process.exit(1); });
