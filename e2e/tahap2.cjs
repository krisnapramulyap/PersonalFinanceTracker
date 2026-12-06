const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const email = `uji${Date.now()}@test.local`;
const rp = (s) => s.replace(/\s/g, "");
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], permissions: ["microphone"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/404|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));

  await page.goto(BASE + "/register");
  await page.fill("#name", "Budi"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.waitForSelector("text=Total saldo semua rekening");

  // --- Chooser
  await page.click('button[aria-label="Catat transaksi"]');
  await page.waitForSelector("text=Ketik transaksi");
  ok(await page.locator("text=Foto struk").isVisible() && await page.locator("text=Suara / kalimat").isVisible(), "tombol + menampilkan Ketik / Foto struk / Suara");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/t2-chooser.png" });

  // --- Suara/kalimat: 3 transaksi sekaligus
  await page.click("text=Suara / kalimat");
  await page.fill('textarea[aria-label="Kalimat transaksi"]', "Tadi beli nasi goreng 20 ribu dan bensin 50 ribu pakai cash, lalu saya menerima gaji 7 juta");
  await page.click('button:has-text("Proses")');
  await page.waitForSelector("text=Periksa sebelum disimpan");
  await page.waitForSelector("select[aria-label='Jenis transaksi']");
  const cards = await page.locator("section:has(select[aria-label='Jenis transaksi'])").count();
  ok(cards === 3, `kalimat dipecah menjadi ${cards} transaksi (harus 3)`);
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/t2-review.png", fullPage: false });
  // koreksi oleh pengguna: ubah nominal kartu pertama jadi 25 ribu
  await page.locator("[role=dialog] section").nth(0).locator('input[inputmode="numeric"]').fill("25000");
  await page.click('button:has-text("Simpan (3)")');
  await page.waitForSelector("text=3 transaksi tersimpan");
  await page.waitForSelector("[role=dialog]", { state: "detached" });
  await page.waitForTimeout(600);
  let text = rp(await page.locator("main").innerText());
  ok(text.includes("Rp6.925.000"), "saldo = 7.000.000 - 25.000 - 50.000 = Rp6.925.000 (koreksi pengguna dipakai)");

  // --- Piutang lewat suara (huruf kecil semua)
  await page.click('button[aria-label="Catat transaksi"]');
  await page.click("text=Suara / kalimat");
  await page.fill('textarea[aria-label="Kalimat transaksi"]', "saya meminjamkan uang kepada andi sebesar 200 ribu");
  await page.click('button:has-text("Proses")');
  await page.waitForSelector("text=Periksa sebelum disimpan");
  ok((await page.locator("select[aria-label='Jenis transaksi']").inputValue()) === "debt_receivable", "terdeteksi sebagai piutang");
  ok((await page.locator('input[placeholder="mis. Andi"]').inputValue()) === "Andi", "nama orang = Andi");
  await page.click('button:has-text("Simpan")');
  await page.waitForSelector("[role=dialog]", { state: "detached" }); // dialog tertutup = simpan (termasuk unggah lampiran) selesai
  await page.waitForSelector("text=1 transaksi tersimpan");
  await page.waitForTimeout(600);
  text = rp(await page.locator("main").innerText());
  ok(text.includes("Rp6.725.000") && text.includes("Piutangaktif") && text.includes("Rp200.000"), "piutang Rp200.000 tercatat; kas berkurang jadi Rp6.725.000; pemasukan/pengeluaran tak berubah");

  // --- Foto struk (gambar dirender lalu dibaca OCR sungguhan)
  const p2 = await ctx.newPage();
  await p2.setViewportSize({ width: 560, height: 760 });
  await p2.setContent(`<body style="margin:0;background:#fff"><div style="width:520px;padding:24px;font:22px 'DejaVu Sans Mono',monospace;line-height:1.5;color:#000">
  <div style="text-align:center;font-weight:bold;font-size:28px">ALFAMART CIPETE</div>
  <div style="text-align:center">JL FATMAWATI NO 12</div>
  <div>02/12/2026 14:32</div><hr>
  <div>INDOMIE GORENG 3 x 3.500 10.500</div>
  <div>AQUA 600ML 2 x 4.000 8.000</div>
  <div>ROTI TAWAR 16.500</div><hr>
  <div>TOTAL 35.000</div><div>TUNAI 50.000</div><div>KEMBALI 15.000</div></div></body>`);
  await p2.screenshot({ path: (process.env.SHOTS_DIR||"/tmp")+"/receipt.png" });
  await p2.close();

  // diagnostik: rekam respons /api/attachments dari dalam halaman (Playwright tidak melihat permintaan lewat service worker)
  await page.evaluate(() => {
    window.__att = [];
    const orig = window.fetch.bind(window);
    window.fetch = async (...a) => {
      const u = String(a[0] && a[0].url ? a[0].url : a[0]);
      try { const r = await orig(...a); if (/\/api\/attachments\?/.test(u)) { const c = r.clone(); window.__att.push(r.status + " " + (await c.text()).slice(0, 160)); } return r; }
      catch (e) { if (/\/api\/attachments\?/.test(u)) window.__att.push("ERR " + e); throw e; }
    };
  });
  await page.click('button[aria-label="Catat transaksi"]');
  await page.click("text=Foto struk");
  await page.waitForSelector('text=Ambil foto');
  await page.setInputFiles('input[type=file]:not([capture])', (process.env.SHOTS_DIR||"/tmp")+"/receipt.png");
  await page.waitForSelector("text=Periksa hasil scan", { timeout: 120000 });
  const amt = await page.locator("[role=dialog] section").nth(0).locator('input[inputmode="numeric"]').inputValue();
  const desc = await page.locator("[role=dialog] section").nth(0).locator("input[maxlength='200']").inputValue();
  console.log("      OCR: nominal =", amt, "| keterangan =", desc);
  ok(amt === "35.000", "OCR membaca total Rp35.000 dari foto struk");
  ok(/alfamart/i.test(desc), "OCR membaca nama toko");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/t2-scan-review.png" });
  const catSel = await page.locator("[role=dialog] section").nth(0).locator("select").nth(1).inputValue();
  if (!catSel) await page.locator("[role=dialog] section").nth(0).locator("select").nth(1).selectOption({ label: "Kebutuhan Rumah" });
  await page.click('button:has-text("Simpan")');
  page.on("requestfailed", (r) => console.log("      REQFAIL", r.method(), r.url().slice(-60), r.failure()?.errorText));
  page.on("response", (r) => { if (r.status() >= 400) console.log("      HTTP", r.status(), r.url().slice(-60)); });
  await page.waitForSelector("[role=dialog]", { state: "detached", timeout: 30000 }).catch(() => {}); // simpan + unggah lampiran selesai
  await page.waitForSelector("text=1 transaksi tersimpan", { timeout: 15000 }).catch(async () => {
    console.log("      DEBUG toast/dialog:", (await page.locator("[data-sonner-toast]").allInnerTexts()).join(" | "), "||", (await page.locator("[role=dialog]").innerText().catch(() => "")).slice(0, 400));
    await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/debug.png" });
    throw new Error("simpan hasil scan gagal");
  });

  console.log("      TOAST:", (await page.locator("[data-sonner-toast]").allInnerTexts()).join(" | "));
  console.log("      UNGGAH LAMPIRAN (dari halaman):", JSON.stringify(await page.evaluate(() => window.__att ?? "tidak ada")));
  // --- Riwayat transaksi
  await page.goto(BASE + "/transaksi");
  await page.waitForSelector("main li button");
  const count = await page.locator("main li button").count();
  ok(count >= 5, `riwayat HP menampilkan ${count} transaksi sebagai daftar`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok(!overflow, "tanpa horizontal scroll di /transaksi (HP)");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/t2-transaksi-mobile.png", fullPage: true });
  // lampiran foto
  page.on("response", async (r) => { if (/attachments|storage/.test(r.url())) console.log("      NET", r.status(), r.url().replace(/\?.*/, "").slice(-70), (await r.text().catch(() => "")).slice(0, 160)); });
  console.log("      TOAST setelah simpan:", (await page.locator("[data-sonner-toast]").allInnerTexts()).join(" | "), "| UNGGAH:", JSON.stringify(await page.evaluate(() => window.__att ?? "tidak ada")));
  // tunggu lampiran benar-benar tercatat di server sebelum membuka detail (unggah berjalan setelah simpan)
  await page.waitForFunction(async () => { const r = await (await fetch("/api/transactions?q=alfamart")).json(); return r.rows.some((x) => x.attachment_count > 0); }, null, { timeout: 15000, polling: 500 }).catch(() => {});
  await page.reload();
  await page.fill('input[aria-label="Cari transaksi"]', "alfamart");
  await page.waitForSelector('main li:has-text("ALFAMART")');
  await page.waitForFunction(() => document.querySelectorAll("main li button").length === 1);
  await page.locator("main li button").first().click();
  await page.waitForSelector("text=Detail transaksi");
  await page.waitForSelector("text=Lampiran", { timeout: 8000 }).then(() => ok(true, "foto struk tersimpan sebagai lampiran & tampil di detail"), () => ok(false, "lampiran tidak tampil"));
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/t2-detail.png" });
  // ubah
  await page.click('button:has-text("Ubah")');
  await page.fill("#amount", "36000");
  await page.click('button:has-text("Simpan perubahan")');
  await page.waitForSelector("text=Perubahan tersimpan");
  await page.waitForTimeout(500);
  ok((await page.locator("main").innerText()).replace(/\s/g, "").includes("36.000"), "ubah transaksi berhasil (36.000)");
  // hapus
  await page.locator("main li button").first().click();
  await page.click('button:has-text("Hapus")');
  await page.click('[role=dialog]:has-text("Hapus transaksi?") button:has-text("Hapus")');
  await page.waitForSelector("text=Transaksi dihapus");
  await page.waitForTimeout(500);
  ok(await page.locator("text=Tidak ada transaksi yang cocok").isVisible(), "hapus transaksi berhasil");

  // --- Kategori
  await page.goto(BASE + "/pengaturan/kategori");
  await page.click('button:has-text("Tambah")');
  await page.fill("#cat-name", "Kucing");
  await page.click('button[aria-label="Ikon heart"]');
  await page.click('button:has-text("Simpan")');
  await page.waitForSelector("text=Kategori tersimpan");
  await page.waitForSelector("text=Kucing", { timeout: 10000 }).catch(() => {});
  ok(await page.locator("text=Kucing").first().isVisible(), "kategori baru 'Kucing' tampil");
  await page.click('button[aria-label="Hapus Kucing"]');
  await page.click('[role=dialog] button:has-text("Hapus")');
  await page.waitForSelector("text=Kategori dihapus");
  await page.waitForSelector("text=Kucing", { state: "detached" }).catch(() => {});
  ok(!(await page.locator("text=Kucing").count()), "kategori dihapus");

  // --- Desktop: tabel
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE + "/transaksi");
  await page.waitForSelector("table");
  ok(await page.locator("table tbody tr").count() >= 4, "desktop menampilkan tabel transaksi");
  await page.screenshot({ path: ""+(process.env.SHOTS_DIR||"/tmp")+"/t2-transaksi-desktop.png" });

  console.log("Error browser:", errors.length ? errors : "tidak ada");
  await browser.close();
})().catch((e) => { console.error("GAGAL:", e.message.split("\n")[0]); process.exit(1); });
