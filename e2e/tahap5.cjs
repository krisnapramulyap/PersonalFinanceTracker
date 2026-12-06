const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ExcelJS = require("exceljs");
const BASE = "http://localhost:3000";
const email = `uji5${Date.now()}@test.local`;
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sft5-"));
const rp = (s) => s.replace(/\s/g, "");
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/404|400|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const main = async () => rp(await page.locator("main").innerText());
  const noOverflow = async (name, p = page) => {
    const o = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok(!o, `tanpa horizontal scroll: ${name}`);
  };
  const get = async (p) => (await page.request.get(BASE + p)).json();
  const post = async (p, data) => { const r = await page.request.post(BASE + p, { data }); if (!r.ok()) throw new Error(p + " " + (await r.text())); return r.json(); };
  const balanceOf = async (name) => Number((await get("/api/ref")).accounts.find((a) => a.name === name).balance);

  await page.goto(BASE + "/register");
  await page.fill("#name", "Rina"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 0 });

  // ================= IMPORT CSV =================
  const csv1 = path.join(tmp, "mutasi-maret.csv");
  fs.writeFileSync(csv1, [
    "Rekening: 1234567890;;;;",
    "Tanggal;Keterangan;Debit;Kredit;Saldo",
    "01/03/2025;TRF GAJI PT ABC;;7.000.000,00;7.000.000,00",
    "02/03/2025;INDOMARET CIPETE;25.000,00;;6.975.000,00",
    "02/03/2025;GOJEK TRIP;18.500,00;;6.956.500,00",
    "02/03/2025;KOPI KENANGAN;20.000,00;;",
    "02/03/2025;KOPI KENANGAN;20.000,00;;",
  ].join("\n"));

  await page.goto(BASE + "/impor");
  await page.waitForSelector("text=Pilih berkas mutasi");
  await page.selectOption("#im-acc", { label: "BCA" });
  await page.setInputFiles("#im-file", csv1);
  await page.waitForSelector("text=baris terbaca");
  let t = await main();
  ok(t.includes("5baristerbaca"), "CSV 5 baris terbaca (header & baris rekening dilewati otomatis)");
  const cats = await page.locator('select[aria-label="Kategori"]').evaluateAll((els) => els.map((e) => e.options[e.selectedIndex].text));
  ok(cats[0] === "Gaji" && cats[1] === "Makanan & Minuman" && cats[2] === "Transportasi", `saran kategori otomatis: ${cats.slice(0, 3).join(", ")}`);
  await page.screenshot({ path: `${SHOTS}/t5-impor-preview.png`, fullPage: true });
  await noOverflow("/impor (pratinjau)");
  await page.click('button:has-text("Impor 5 transaksi")');
  await page.waitForSelector("text=5 transaksi berhasil diimpor");
  // saldo dibaca setelah penulisan di server benar-benar terlihat (hindari membaca sesaat sebelum selesai)
  let bal1 = await balanceOf("BCA");
  for (let i = 0; i < 20 && bal1 !== 6916500; i++) { await page.waitForTimeout(500); bal1 = await balanceOf("BCA"); }
  if (bal1 !== 6916500) {
    const refd = await get("/api/ref");
    console.log("      DIAG rekening:", JSON.stringify(refd.accounts.map((a) => [a.name, a.balance, a.tx_count])));
    console.log("      DIAG riwayat impor:", JSON.stringify(await get("/api/import/history")).slice(0, 400));
  }
  ok(bal1 === 6916500, `saldo BCA setelah impor = 7.000.000 − 25.000 − 18.500 − 2×20.000 = ${bal1}`);

  // impor ulang berkas yang sama -> semua ditandai duplikat
  await page.click('button:has-text("Impor berkas lain")');
  await page.selectOption("#im-acc", { label: "BCA" });
  await page.setInputFiles("#im-file", csv1);
  await page.waitForSelector("text=sudah pernah diimpor");
  await page.waitForSelector("text=Sudah diimpor");
  const dupBadges = await page.locator("text=Sudah diimpor").count();
  ok(dupBadges === 5, `impor ulang: ${dupBadges}/5 baris ditandai "Sudah diimpor" & tidak terpilih`);
  ok(await page.locator('button:has-text("Impor 0 transaksi")').isDisabled(), "tombol impor nonaktif bila tidak ada baris terpilih");
  // paksa pilih semua -> server tetap menolak duplikat
  await page.click("text=Pilih semua");
  await page.click('button:has-text("Impor 5 transaksi")');
  await page.waitForSelector("text=berhasil diimpor");
  t = await main();
  ok(t.includes("0transaksiberhasilditimpor".replace("ditimpor", "diimpor")) && t.includes("5barisdilewati"), "dipaksa pun server melewati 5 duplikat (0 masuk)");
  ok((await balanceOf("BCA")) === bal1, "saldo tidak berubah setelah impor ulang");

  // berkas tumpang-tindih: 2 baris lama + 1 baru
  const csv2 = path.join(tmp, "mutasi-lanjutan.csv");
  fs.writeFileSync(csv2, ["Tanggal,Keterangan,Debit,Kredit", "02/03/2025,INDOMARET CIPETE,\"25.000\",", "02/03/2025,GOJEK TRIP,18500,", "10/03/2025,PLN LISTRIK,100.000,"].join("\n"));
  await page.click('button:has-text("Impor berkas lain")');
  await page.selectOption("#im-acc", { label: "BCA" });
  await page.setInputFiles("#im-file", csv2);
  await page.waitForSelector("text=baris terbaca");
  await page.waitForSelector("text=Sudah diimpor");
  t = await main();
  ok(t.includes("3baristerbaca") && t.includes("2sudahpernahdiimpor"), "berkas tumpang-tindih: 2 duplikat terdeteksi, 1 baru");
  await page.click('button:has-text("Impor 1 transaksi")');
  await page.waitForSelector("text=1 transaksi berhasil diimpor");

  // ================= IMPORT XLSX =================
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Mutasi");
  ws.addRow(["Tgl Transaksi", "Uraian", "Jumlah"]);
  ws.addRow([new Date(Date.UTC(2025, 2, 5)), "NETFLIX.COM", -54000]);
  ws.addRow([new Date(Date.UTC(2025, 2, 6)), "BONUS TAHUNAN", 500000]);
  const xlsx = path.join(tmp, "mutasi.xlsx");
  await wb.xlsx.writeFile(xlsx);
  await page.click('button:has-text("Impor berkas lain")');
  await page.selectOption("#im-acc", { label: "BCA" });
  await page.setInputFiles("#im-file", xlsx);
  await page.waitForSelector("text=baris terbaca");
  t = await main();
  ok(t.includes("2baristerbaca"), "XLSX terbaca (tanggal Excel & angka bertanda)");
  const kinds = await page.locator('select[aria-label="Jenis"]').evaluateAll((els) => els.map((e) => e.value));
  ok(kinds.join() === "expense,income", "XLSX: jumlah negatif = pengeluaran, positif = pemasukan");
  await page.click('button:has-text("Impor 2 transaksi")');
  await page.waitForSelector("text=2 transaksi berhasil diimpor");
  // berkas bukan xlsx/csv ditolak
  const bad = path.join(tmp, "x.pdf"); fs.writeFileSync(bad, "%PDF-1.4");
  await page.click('button:has-text("Impor berkas lain")');
  await page.setInputFiles("#im-file", bad);
  await page.waitForSelector("text=Format tidak didukung");
  ok(true, "format selain CSV/XLSX ditolak dengan pesan jelas");

  // ================= LAPORAN =================
  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 1000, account_id: (await get("/api/ref")).accounts.find((a) => a.name === "BCA").id,
    category_id: (await get("/api/ref")).categories.find((c) => c.name === "Lainnya").id, occurred_at: "2025-03-20T05:00:00.000Z", description: "=HYPERLINK(\"http://x\")" });
  await page.goto(BASE + "/laporan");
  await page.click('button:has-text("Pilih tanggal")');
  await page.fill('input[aria-label="Dari tanggal"]', "2025-03-01");
  await page.fill('input[aria-label="Sampai tanggal"]', "2025-03-31");
  await page.waitForSelector("text=Rp7.500.000");
  t = await main();
  ok(t.includes("Rp7.500.000"), "laporan: pemasukan Rp7.500.000 (gaji + bonus)");
  ok(t.includes("Rp238.500"), "laporan: pengeluaran Rp238.500 (termasuk entri uji Rp1.000)");
  ok(t.includes("Pengeluaranterbesar") || t.toLowerCase().includes("pengeluaranterbesar"), "laporan menampilkan pengeluaran terbesar");
  await page.screenshot({ path: `${SHOTS}/t5-laporan.png`, fullPage: true });
  await noOverflow("/laporan");

  // unduhan
  const dl = async (label) => { const [d] = await Promise.all([page.waitForEvent("download"), page.click(`button:has-text("${label}")`)]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return f; };
  const xf = await dl("Excel (.xlsx)");
  const rb = new ExcelJS.Workbook(); await rb.xlsx.readFile(xf);
  ok(rb.worksheets.map((w) => w.name).join() === "Ringkasan,Transaksi,Per Kategori,Per Rekening", "Excel: 4 sheet (Ringkasan, Transaksi, Per Kategori, Per Rekening)");
  const wt = rb.getWorksheet("Transaksi");
  ok(wt.rowCount === 1 + 9, `Excel: sheet Transaksi berisi 9 baris data (${wt.rowCount - 1})`);
  ok(String(wt.getRow(wt.rowCount).getCell(6).value).startsWith("'="), "Excel: teks berawalan '=' dinetralkan (anti formula-injection)");
  const cf = await dl("CSV");
  const csvTxt = fs.readFileSync(cf, "utf8");
  ok(csvTxt.charCodeAt(0) === 0xfeff && csvTxt.includes("Tanggal,Jam,Jenis"), "CSV: BOM UTF-8 + header benar");
  ok(csvTxt.includes("'=HYPERLINK") && !/,=HYPERLINK/.test(csvTxt), "CSV: anti formula-injection");
  ok(csvTxt.trim().split("\r\n").length === 10, "CSV: 9 baris data + header");
  const pf = await dl("PDF");
  const pdfBuf = fs.readFileSync(pf);
  ok(pdfBuf.subarray(0, 5).toString() === "%PDF-" && pdfBuf.length > 3000, `PDF valid (${pdfBuf.length} byte)`);

  // ================= BATALKAN IMPOR =================
  await page.goto(BASE + "/impor");
  await page.waitForSelector("text=Riwayat impor");
  await page.click('button[aria-label="Batalkan impor mutasi-maret.csv"]');
  await page.click('button:has-text("Batalkan impor")');
  await page.waitForSelector("text=Impor dibatalkan");
  const afterUndo = await balanceOf("BCA");
  // sisa: PLN −100.000, NETFLIX −54.000, BONUS +500.000, entri uji −1.000
  ok(afterUndo === -100000 - 54000 + 500000 - 1000, `batalkan impor menghapus hanya transaksi impor itu (saldo ${afterUndo})`);

  // ================= BACKUP & RESTORE =================
  const before = await get("/api/transactions?limit=100");
  const balBefore = await balanceOf("BCA");
  const backupRes = await page.request.get(BASE + "/api/backup");
  ok(backupRes.ok() && /attachment/.test(backupRes.headers()["content-disposition"] ?? ""), "API cadangan mengembalikan berkas unduhan");
  const backupText = await backupRes.text();
  const backup = JSON.parse(backupText);
  ok(backup.format === "sft-backup" && backup.tables.transactions.length === before.total, `cadangan memuat ${backup.tables.transactions.length} transaksi`);
  ok(!backupText.includes("password_hash") && !backupText.includes("sft_session"), "cadangan tidak memuat kredensial");
  const backupFile = path.join(tmp, "cadangan.json"); fs.writeFileSync(backupFile, backupText);

  // ubah data: hapus 1 transaksi lewat API lalu pulihkan lewat UI
  await page.request.delete(BASE + "/api/transactions/" + before.rows[0].id);
  ok((await get("/api/transactions?limit=1")).total === before.total - 1, "data diubah (1 transaksi dihapus)");

  await page.goto(BASE + "/pengaturan/cadangan");
  await page.setInputFiles("#bk-file", backupFile);
  await page.waitForSelector("text=Pulihkan data?");
  ok(await page.locator('[role=dialog] button:has-text("Pulihkan")').isDisabled(), "tombol pulihkan nonaktif sebelum mengetik GANTI");
  await page.screenshot({ path: `${SHOTS}/t5-restore-confirm.png` });
  await page.fill("#bk-confirm", "GANTI");
  await page.click('[role=dialog] button:has-text("Pulihkan")');
  await page.waitForSelector("text=Data berhasil dipulihkan");
  const restored = await get("/api/transactions?limit=1");
  ok(restored.total === before.total, `pemulihan mengembalikan ${restored.total}/${before.total} transaksi`);
  ok((await balanceOf("BCA")) === balBefore, "saldo BCA sama dengan sebelum perubahan");
  ok(!(await get("/api/transactions?limit=100")).rows.some((r) => r.id === before.rows[0].id), "id baru dibuat saat pemulihan (tidak bentrok antar akun)");
  await noOverflow("/pengaturan/cadangan");

  // cadangan rusak -> ditolak & data lama utuh (atomik)
  const broken = JSON.parse(backupText);
  broken.tables.transactions[0].kind = "bukan-jenis";
  let r = await page.request.post(BASE + "/api/backup/restore?confirm=replace", { data: JSON.stringify(broken), headers: { "content-type": "application/json" } });
  ok(r.status() === 400, `cadangan dengan data tidak valid ditolak (${r.status()})`);
  ok((await get("/api/transactions?limit=1")).total === before.total, "gagal pulih: data lama tetap utuh (rollback)");
  r = await page.request.post(BASE + "/api/backup/restore", { data: backupText, headers: { "content-type": "application/json" } });
  ok(r.status() === 400, "pemulihan tanpa konfirmasi ditolak");
  r = await page.request.post(BASE + "/api/backup/restore?confirm=replace", { data: JSON.stringify({ hello: "world" }), headers: { "content-type": "application/json" } });
  ok(r.status() === 400, "berkas JSON bukan cadangan ditolak");

  // pulihkan cadangan ke AKUN LAIN (id tidak boleh bentrok)
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + "/register");
  await p2.fill("#name", "Orang Lain"); await p2.fill("#email", `lain${Date.now()}@test.local`); await p2.fill("#password", "rahasia123");
  await p2.click("button[type=submit]");
  await p2.waitForURL("**/dashboard");
  const r2 = await p2.request.post(BASE + "/api/backup/restore?confirm=replace", { data: backupText, headers: { "content-type": "application/json" } });
  ok(r2.ok(), `cadangan dapat dipulihkan ke akun lain (${r2.status()})`);
  const t2 = await (await p2.request.get(BASE + "/api/transactions?limit=1")).json();
  ok(t2.total === before.total, "akun lain menerima semua transaksi");
  const mine = await get("/api/transactions?limit=1");
  ok(mine.total === before.total, "akun pertama tidak terpengaruh");

  // ================= desktop =================
  const d = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await d.newPage();
  await dp.goto(BASE + "/login");
  await dp.fill("#email", email); await dp.fill("#password", "rahasia123");
  await dp.click("button[type=submit]");
  await dp.waitForURL("**/dashboard");
  for (const p of ["/laporan", "/impor", "/pengaturan/cadangan"]) {
    await dp.goto(BASE + p); await dp.waitForTimeout(1000);
    await noOverflow(`desktop ${p}`, dp);
  }
  await dp.goto(BASE + "/laporan"); await dp.waitForTimeout(1200);
  await dp.screenshot({ path: `${SHOTS}/t5-laporan-desktop.png`, fullPage: true });

  console.log("Error browser:", errors.length ? errors : "tidak ada");
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error("GAGAL: " + e.message); process.exit(1); });
