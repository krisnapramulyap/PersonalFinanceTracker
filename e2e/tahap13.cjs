// E2E Tahap 13: analis ketikan (banyak transaksi per kalimat, kategori otomatis, utang/piutang)
// dan ketahanan mikrofon (macet -> pesan + cadangan; normal -> hasil diproses; tombol berhenti selalu bekerja).
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const email = `analis${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const ctx = await browser.newContext({ ...devices["Pixel 7"], permissions: ["microphone"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|50[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  await page.goto(BASE + "/register");
  await page.fill("#name", "Analis"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.waitForSelector("text=Total saldo semua rekening");
  for (const a of [["Uang Tunai", "cash"], ["BCA", "bank"], ["CC BCA", "credit"], ["Bank DKI", "bank"]]) await page.request.post(BASE + "/api/accounts", { data: { name: a[0], type: a[1], initial_balance: a[1] === "credit" ? 0 : 5000000 }, headers: { origin: BASE } });
  await page.request.post(BASE + "/api/categories", { data: { name: "Kucing", kind: "expense", icon: "heart", color: "#f59e0b" }, headers: { origin: BASE } });

  async function openSentence() {
    await page.goto(BASE + "/dashboard");
    await page.waitForSelector("text=Total saldo semua rekening");
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Suara / kalimat");
  }
  async function analyse(sentence) {
    await openSentence();
    await page.fill('textarea[aria-label="Kalimat transaksi"]', sentence);
    await page.click('button:has-text("Proses")');
    await page.waitForSelector("text=Periksa sebelum disimpan");
    await page.waitForSelector("select[aria-label='Jenis transaksi']");
    return page.evaluate(() => [...document.querySelectorAll("[role=dialog] section")].map((s) => {
      const sels = [...s.querySelectorAll("select")];
      const kind = s.querySelector("select[aria-label='Jenis transaksi']").value;
      const amount = (s.querySelector('input[inputmode="numeric"]')?.value ?? "").replace(/\D/g, "");
      const cat = sels.map((x) => x.selectedOptions[0]?.textContent ?? "").find((t) => /Kebutuhan|Makanan|Transportasi|Hiburan|Kucing|Tagihan|Gaji|Lainnya/.test(t)) ?? "";
      const person = s.querySelector('input[placeholder="mis. Andi"]')?.value ?? "";
      return { kind, amount, cat, person };
    }));
  }

  // 1. banyak transaksi, kategori otomatis
  let r = await analyse("beli sabun 5.500 beli makan 12.000 bensin 20rb");
  ok(r.length === 3, `3 transaksi dari satu kalimat tanpa pemisah (${r.length})`);
  ok(r[0]?.amount === "5500" && /Kebutuhan Rumah/.test(r[0].cat), `sabun 5.500 → ${r[0]?.cat}`);
  ok(r[1]?.amount === "12000" && /Makanan/.test(r[1].cat), `makan 12.000 → ${r[1]?.cat}`);
  ok(r[2]?.amount === "20000" && /Transportasi/.test(r[2].cat), `bensin 20rb → ${r[2]?.cat}`);

  // 2. campur pengeluaran, pemasukan, piutang
  r = await analyse("terima gaji 5jt pinjamkan budi 200rb beli kopi 15rb");
  ok(r.map((x) => x.kind).join() === "income,debt_receivable,expense", `jenis: ${r.map((x) => x.kind)}`);
  ok(r[1]?.person === "Budi" && r[1]?.amount === "200000", `piutang ke ${r[1]?.person} ${r[1]?.amount}`);

  // 3. kategori buatan pengguna
  r = await analyse("beli pasir kucing 45rb");
  ok(/Kucing/.test(r[0]?.cat ?? ""), `kategori buatan sendiri dikenali: ${r[0]?.cat}`);


  // 4b. catatan mengalir, satu baris satu catatan, persis seperti diketik
  await openSentence();
  ok(await page.locator("[role=dialog] button:has-text('Beli sabun')").count() === 0, "tidak ada tombol contoh/rekomendasi");
  await page.fill('textarea[aria-label="Kalimat transaksi"]', "beli makan ayam\ngoreng 15.000 pake cc bca\ntransfer ke nindya 150.000 untuk pinjaman sementara untuk coaching\nuang masuk dari a 30.000 uang patungan\ntransfer dari bank dki 3.000.000 ke bank dki 3.000.000 kena admin bank 2.500");
  await page.click('button:has-text("Proses")');
  await page.waitForSelector("text=Periksa sebelum disimpan");
  await page.waitForSelector("select[aria-label='Jenis transaksi']");
  const flow = await page.evaluate(() => [...document.querySelectorAll("[role=dialog] section")].map((s) => ({
    kind: s.querySelector("select[aria-label='Jenis transaksi']").value,
    amount: (s.querySelector('input[inputmode="numeric"]')?.value ?? "").replace(/\D/g, ""),
    person: s.querySelector('input[placeholder="mis. Andi"]')?.value ?? "",
    selects: [...s.querySelectorAll("select")].map((x) => x.selectedOptions[0]?.textContent ?? ""),
  })));
  ok(flow.length === 5, `lima baris menjadi ${flow.length} transaksi`);
  ok(flow.map((x) => x.kind).join() === "expense,debt_receivable,income,transfer,expense", `jenis: ${flow.map((x) => x.kind)}`);
  ok(flow.map((x) => x.amount).join() === "15000,150000,30000,3000000,2500", `nominal: ${flow.map((x) => x.amount)}`);
  ok(flow[0]?.selects.some((t) => /CC BCA/.test(t)), "'pake cc bca' memilih rekening CC BCA");
  ok(flow[1]?.person === "Nindya", `piutang ke ${flow[1]?.person}`);
  ok(flow[4]?.selects.some((t) => /Bank DKI/.test(t)), "biaya admin dibebankan ke Bank DKI");

  // 4c. kalimat transfer: DKI -> BCA, admin dari DKI, "uang masuk ke bca sejumlah tersebut" bukan pemasukan baru
  await analyse("trf dari bank dki ke bank bca 3.000.000 dan kena admin 2.500 dari bank dkinya, uang masuk ke rekening bca sejumlah tersebut");
  ok(await page.locator("[data-testid=ambiguity]").count() === 0, "kalimat jelas: tanpa permintaan konfirmasi");
  const cards = await page.evaluate(() => [...document.querySelectorAll("[role=dialog] section")].map((s) => ({
    kind: s.querySelector("select[aria-label='Jenis transaksi']").value,
    amount: (s.querySelector('input[inputmode="numeric"]')?.value ?? "").replace(/\D/g, ""),
    selects: [...s.querySelectorAll("select")].map((x) => x.selectedOptions[0]?.textContent ?? ""),
  })));
  ok(cards.length === 2 && cards[0].kind === "transfer" && cards[1].kind === "expense", `satu transfer + satu biaya admin (${cards.map((c) => c.kind)})`);
  ok(cards[0]?.selects.includes("Bank DKI") && cards[0]?.selects.includes("BCA"), "transfer dari Bank DKI ke BCA");
  ok(cards[1]?.amount === "2500" && cards[1]?.selects.includes("Bank DKI"), "admin 2.500 dibebankan ke Bank DKI");
  await page.click('button:has-text("Simpan (2)")');
  await page.waitForSelector("text=2 transaksi tersimpan");
  const accs = await (await page.request.get(BASE + "/api/ref")).json();
  const bal = (n) => Number((accs.accounts ?? accs).find((a) => a.name === n)?.balance);
  ok(bal("Bank DKI") === 1997500 && bal("BCA") === 8000000, `saldo: DKI ${bal("Bank DKI")} (=1.997.500), BCA ${bal("BCA")} (=8.000.000), tanpa pemasukan ganda`);

  // 4d. ambigu -> konfirmasi dulu, simpan terkunci sampai dipilih
  await analyse("transfer dari bank dki 500rb ke bank dki");
  ok(await page.locator("[data-testid=ambiguity]").count() === 1, "ambigu: muncul kotak konfirmasi");
  ok(await page.locator('[role=dialog] button:has-text("Simpan")').last().isDisabled(), "tombol Simpan terkunci sebelum dikonfirmasi");
  await page.locator('[data-testid=ambiguity] button:has-text("BCA")').first().click();
  ok(await page.locator("[data-testid=ambiguity]").count() === 0, "memilih tujuan menutup konfirmasi");
  ok(!(await page.locator('[role=dialog] button:has-text("Simpan")').last().isDisabled()), "tombol Simpan terbuka setelah dikonfirmasi");
  await analyse("transfer ke nindya 150.000");
  ok(await page.locator("[data-testid=ambiguity]").count() === 1, "kirim ke orang tanpa kata pinjaman: tanya pengeluaran atau pinjaman");
  await page.locator('[data-testid=ambiguity] button:has-text("Piutang")').first().click();
  ok((await page.locator("select[aria-label='Jenis transaksi']").inputValue()) === "debt_receivable", "dipilih piutang: jenis berubah");

  // 5. mikrofon macet: audio tak pernah mulai -> pesan + tombol kembali normal + cadangan terlihat
  await page.addInitScript(() => {
    window.__mode = "stuck";
    class FakeSR {
      constructor() { this.continuous = false; }
      start() { if (window.__mode === "stuck") return; const first = !window.__spoke; window.__spoke = true; setTimeout(() => this.onaudiostart?.(), 50); if (first) setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: "beli kopi 15 ribu" }], { isFinal: true, length: 1 })] }); }, 300); setTimeout(() => this.onend?.(), 700); }
      stop() { setTimeout(() => this.onend?.(), 50); }
      abort() {}
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  });
  await openSentence();
  await page.click('button[aria-label="Mulai bicara"]');
  await page.waitForSelector("text=Mikrofon menyala tetapi tidak merekam", { timeout: 15000 }).then(() => ok(true, "mikrofon macet terdeteksi dan dijelaskan (tidak menggantung)"), () => ok(false, "mikrofon macet tidak terdeteksi"));
  const idle = await page.locator("[role=dialog] button.rounded-full.bg-red-500").count();
  ok(idle === 0, "tombol mikrofon kembali ke keadaan siap setelah macet");

  // 6. mikrofon normal: hasil ucapan langsung diproses
  await page.evaluate(() => { window.__mode = "ok"; });
  await page.click('button[aria-label="Mulai bicara"]');
  await page.waitForSelector("text=Periksa sebelum disimpan", { timeout: 15000 }).then(() => ok(true, "ucapan 'beli kopi 15 ribu' langsung diproses ke layar periksa"), () => ok(false, "ucapan tidak diproses"));

  errors.length && console.log(errors.join("\n"));
  ok(errors.length === 0, "tanpa error browser");
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
