// E2E Tahap 8: dwibahasa Indonesia / Inggris.
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const email = `lang${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const ID_WORDS = /\b(Simpan|Batal|Tambah|Pengaturan|Rekening|Tagihan|Anggaran|Pemasukan|Pengeluaran|Laporan|Langganan|Tabungan|Transaksi|Hapus|Ubah|Bahasa Indonesia|Belum ada|Lihat semua)\b/;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const text = async () => (await page.locator("body").innerText());
  const lang = async () => page.evaluate(() => document.documentElement.lang);

  // 1. Default Indonesia
  await page.goto(BASE + "/login");
  ok((await text()).includes("Masuk"), "default: halaman masuk berbahasa Indonesia");
  ok((await lang()) === "id", "html lang=id");

  // 2. Ganti ke Inggris di halaman masuk (tombol kompak)
  await page.click("button[lang=en]");
  await page.waitForFunction(() => document.body.innerText.includes("Sign in"));
  ok((await lang()) === "en", "html lang=en setelah ganti");
  ok(!(await text()).includes("Masuk dengan"), "halaman masuk tanpa teks Indonesia");
  await page.reload();
  ok((await text()).includes("Sign in"), "bahasa bertahan setelah reload (cookie)");
  ok((await page.title()).length > 0 && !/Masuk/.test(await page.title()), "judul tab mengikuti bahasa: " + (await page.title()));

  // 3. Daftar saat Inggris -> kategori & rekening bawaan berbahasa Inggris
  await page.goto(BASE + "/register");
  await page.fill("#name", "Lena"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  const ref = await (await page.request.get(BASE + "/api/ref")).json();
  ok(ref.categories.some((c) => c.name === "Food & Drink" && c.default_key === "expense.food"), "kategori bawaan berbahasa Inggris");
  ok(ref.accounts.some((a) => a.name === "Cash"), "rekening tunai bernama Cash");

  // 4. Halaman utama tanpa kata Indonesia
  for (const path of ["/dashboard", "/transaksi", "/rekening", "/anggaran", "/utang-piutang", "/tagihan", "/langganan", "/tabungan", "/laporan", "/impor", "/asisten", "/notifikasi", "/pengaturan", "/pengaturan/kategori", "/pengaturan/cadangan"]) {
    await page.goto(BASE + path);
    await page.waitForLoadState("networkidle");
    const t = await text();
    const hit = t.match(ID_WORDS);
    // di /pengaturan label pilihan bahasa "Bahasa Indonesia" memang tampil
    ok(!hit || (path === "/pengaturan" && hit[0] === "Bahasa Indonesia"), `EN ${path} tanpa kata Indonesia${hit ? " (ditemukan: " + hit[0] + ")" : ""}`);
  }
  await page.goto(BASE + "/dashboard");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${SHOTS}/t8-dashboard-en.png` });

  // 5. Galat API berbahasa Inggris
  const bad = await page.request.post(BASE + "/api/accounts", { data: { name: "", type: "bank" }, headers: { origin: BASE } });
  const badBody = await bad.json();
  ok(!bad.ok() && !/[Nn]ama|wajib|harus/.test(JSON.stringify(badBody)), "galat validasi API berbahasa Inggris: " + JSON.stringify(badBody).slice(0, 80));

  // 6. Input pintar bahasa Inggris
  const acc = await (await page.request.post(BASE + "/api/accounts", { data: { name: "BCA", type: "bank", initial_balance: 1000000 }, headers: { origin: BASE } })).json();
  ok(!!acc.id, "rekening BCA dibuat");

  // 7. Ganti ke Indonesia lewat Pengaturan -> kategori ikut dilokalkan
  await page.goto(BASE + "/pengaturan");
  await page.click("button[role=radio]:has-text('Bahasa Indonesia')");
  await page.waitForFunction(() => document.body.innerText.includes("Pengaturan"));
  ok((await lang()) === "id", "kembali ke Indonesia lewat Pengaturan");
  const ref2 = await (await page.request.get(BASE + "/api/ref")).json();
  ok(ref2.categories.some((c) => c.name === "Makanan & Minuman"), "kategori bawaan dilokalkan ke Indonesia");
  ok(ref2.accounts.some((a) => a.name === "Uang Tunai"), "rekening tunai kembali Uang Tunai");
  ok(ref2.accounts.some((a) => a.name === "BCA"), "rekening buatan pengguna tidak berubah");

  // 8. Bahasa tersimpan di profil: konteks baru (tanpa cookie) mengikuti profil setelah masuk
  await ctx.clearCookies();
  const ctx2 = await browser.newContext({ ...devices["Pixel 7"] });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + "/login");
  ok((await p2.locator("body").innerText()).includes("Masuk"), "konteks baru default Indonesia");
  await p2.request.post(BASE + "/api/auth/login", { data: { email, password: "rahasia123" }, headers: { origin: BASE } });
  await p2.goto(BASE + "/pengaturan");
  ok((await p2.evaluate(() => document.documentElement.lang)) === "id", "bahasa profil dipakai setelah masuk di perangkat baru");

  ok(errors.length === 0, "tanpa error browser" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error("GAGAL: " + e.message); process.exit(1); });
