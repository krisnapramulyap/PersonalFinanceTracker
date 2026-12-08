// E2E Tahap 12: akurasi pembaca suara/kalimat dan foto struk.
//  - suara: nominal berbentuk kata majemuk dan slang lewat layar "Suara / kalimat"
//  - rute transkripsi cadangan (tanpa kunci pengguna -> ditolak rapi)
//  - foto struk sulit (miring, bayangan, total di baris bawah, teks kecil) dibaca OCR sungguhan di browser
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const { CASES, html } = require("./lib/receipts.cjs");
const BASE = "http://localhost:3000";
const DIR = process.env.SHOTS_DIR || "/tmp";
const email = `input${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const REQUIRED = ["bersih", "panjang-kecil", "miring", "bayangan", "kontras-rendah", "total-baris-bawah", "qris-resto"];

(async () => {
  const browser = await chromium.launch();
  const gen = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|50[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  await page.goto(BASE + "/register");
  await page.fill("#name", "Input"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.request.post(BASE + "/api/accounts", { data: { name: "Tunai", type: "cash", initial_balance: 1_000_000 }, headers: { origin: BASE } });

  // 1. suara/kalimat: angka kata majemuk + slang
  async function speak(sentence) {
    await page.goto(BASE + "/dashboard");
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Suara / kalimat");
    await page.fill('textarea[aria-label="Kalimat transaksi"]', sentence);
    await page.click('button:has-text("Proses")');
    await page.waitForSelector("text=Periksa sebelum disimpan");
    await page.waitForSelector("select[aria-label='Jenis transaksi']");
    const n = await page.locator("[role=dialog] section").count();
    const out = [];
    for (let i = 0; i < n; i++) out.push((await page.locator("[role=dialog] section").nth(i).locator('input[inputmode="numeric"]').first().inputValue()).replace(/\D/g, ""));
    return out;
  }
  let r = await speak("tadi bayar listrik dua ratus lima puluh ribu dan beli kopi goceng");
  ok(JSON.stringify(r) === JSON.stringify(["250000", "5000"]), "suara: 'dua ratus lima puluh ribu' + 'goceng' → " + r);
  r = await speak("terima gaji lima juta dua ratus ribu");
  ok(JSON.stringify(r) === JSON.stringify(["5200000"]), "suara: 'lima juta dua ratus ribu' → " + r);
  r = await speak("bayar kos 1 juta 500 ribu");
  ok(JSON.stringify(r) === JSON.stringify(["1500000"]), "kalimat: '1 juta 500 ribu' digabung → " + r);
  r = await speak("beli tiket dua setengah juta");
  ok(JSON.stringify(r) === JSON.stringify(["2500000"]), "suara: 'dua setengah juta' → " + r);
  await page.screenshot({ path: `${DIR}/tahap12-suara.png` });

  // 2. rute transkripsi cadangan: butuh login, same-origin, dan kunci AI
  const H = { origin: BASE };
  const anon = await (await browser.newContext()).request.post(BASE + "/api/ai/transcribe", { data: { audio: "AAAA", mime: "audio/webm" }, headers: H });
  ok(anon.status() === 401, "transkripsi tanpa login ditolak (401)");
  const noKey = await page.request.post(BASE + "/api/ai/transcribe", { data: { audio: "AAAA", mime: "audio/webm" }, headers: H });
  ok(noKey.status() === 501, "tanpa kunci Gemini pengguna → 501 (aplikasi memakai pemroses lokal)");
  const bad = await page.request.post(BASE + "/api/ai/transcribe", { data: { audio: "AAAA", mime: "text/html" }, headers: H });
  ok([400, 501].includes(bad.status()), "tipe audio tidak valid tidak diterima");

  // 3. foto struk sulit lewat UI
  let good = 0;
  for (const c of CASES.filter((x) => REQUIRED.includes(x.id))) {
    await gen.setContent(html(c));
    const file = `${DIR}/t12-${c.id}.jpg`;
    await gen.locator(".s").screenshot({ path: file, type: "jpeg", quality: c.quality });
    await page.goto(BASE + "/dashboard");
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Foto struk");
    await page.setInputFiles("input[type=file]:not([capture])", file);
    await page.waitForSelector("text=Periksa hasil scan", { timeout: 150000 });
    const amt = (await page.locator("[role=dialog] input[inputmode=numeric]").first().inputValue()).replace(/\D/g, "");
    const desc = await page.locator("[role=dialog] input[maxlength='200']").first().inputValue().catch(() => "");
    const okT = amt === String(c.total);
    good += okT;
    ok(okT, `struk "${c.id}": total ${c.total} → ${amt}`);
    ok(new RegExp(c.merchant.split(" ")[0], "i").test(desc), `struk "${c.id}": nama toko terbaca (${desc})`);
  }
  ok(good === REQUIRED.length, `semua ${REQUIRED.length} struk sulit terbaca benar`);
  errors.length && console.log(errors.join("\n"));
  ok(errors.length === 0, "tanpa error browser");
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
