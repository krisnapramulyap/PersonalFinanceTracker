// E2E Tahap 73: alur "Investasi apa?" seperti iPhone — jenis → formulir per jenis → harga otomatis (emas dunia/merek, kripto, saham BEI), beli pertama = transfer.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "src"); await p.fill("#email", `src${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const bank = await (await p.request.fetch(BASE + "/api/accounts", { method: "POST", data: { name: "BCA", type: "bank", initial_balance: 50000000 }, headers: H })).json();
  const list = async () => (await (await p.request.get(BASE + "/api/investments")).json());
  const balance = async () => Number((await (await p.request.get(BASE + "/api/ref")).json()).accounts.find((a) => a.id === bank.id).balance);

  async function open() {
    await p.goto(BASE + "/investasi");
    await p.click('[data-testid="inv-add"]');
    await p.waitForSelector('[data-testid="ia-kinds"]');
  }
  const save = async () => { await p.click('[data-testid="ia-save"]'); await p.waitForSelector('[data-testid="ia-form"]', { state: "detached", timeout: 20000 }); };

  await open();
  ok((await p.locator("[data-kind]").count()) === 7, "tujuh jenis investasi dengan subjudul");
  ok(/Dalam gram/.test(await p.locator('[data-kind="gold"]').innerText()), "subjudul emas tampil");

  // emas dunia + beli pertama dari BCA (transfer, bukan pengeluaran)
  await p.click('[data-kind="gold"]');
  ok((await p.inputValue("#ia-gold")) === "world", "emas: harga mengikuti emas dunia");
  await p.fill("#ia-qty", "5"); await p.fill("#ia-amount", "10000000");
  await p.selectOption("#ia-cash", bank.id);
  await save();
  let d = await list();
  const gold = d.holdings.find((h) => h.name === "Emas");
  ok(gold && gold.external_symbol === "XAU" && Math.abs(Number(gold.price_divisor) - 31.1034768) < 1e-6, "emas dunia → XAU / 31,1034768");
  ok(Number(gold.units) === 5 && Number(gold.trade_count) === 1, "beli pertama tercatat sebagai transaksi beli (5 gram)");
  ok((await balance()) === 40000000, `kas dipindah dari BCA ke rekening investasi (saldo ${await balance()})`);
  ok(d.accounts.length === 1 && /nvest/i.test(d.accounts[0].name), "rekening Investasi dibuat otomatis");
  const exp = await (await p.request.get(BASE + "/api/transactions?kind=expense")).json();
  ok(exp.total === 0, "beli investasi bukan pengeluaran");

  // saham BEI: lot × 100, IDX+kode
  await open();
  await p.click('[data-kind="stock"]');
  await p.fill("#ia-name", "bbca"); await p.fill("#ia-qty", "2"); await p.fill("#ia-amount", "1800000");
  ok(/200 lembar/.test(await p.locator('[data-testid="ia-avg"]').innerText()), "saham: 2 lot = 200 lembar, rata-rata dihitung");
  await save();
  const bbca = (await list()).holdings.find((h) => h.name === "BBCA");
  ok(bbca && bbca.external_symbol === "IDXBBCA" && Number(bbca.units) === 200, "saham → IDXBBCA, 200 lembar");

  // kripto: pilih koin dari daftar
  await open();
  await p.click('[data-kind="crypto"]');
  await p.waitForSelector('[data-testid="ia-coins"]');
  await p.fill('input[placeholder="Kode atau nama koin"]', "ether");
  await p.click('[data-coin="ETH"]');
  await p.fill("#ia-qty", "0.5"); await p.fill("#ia-amount", "2000000");
  await save();
  const eth = (await list()).holdings.find((h) => h.symbol === "ETH");
  ok(eth && eth.external_symbol === "ETH" && eth.name === "Ethereum", "kripto → ETH (Ethereum)");

  // emas per merek
  await open();
  await p.click('[data-kind="gold"]');
  await p.selectOption("#ia-gold", "GLDUBS");
  await p.fill("#ia-name", "Emas UBS"); await p.fill("#ia-qty", "2"); await p.fill("#ia-amount", "2000000");
  await save();
  const ubs = (await list()).holdings.find((h) => h.name === "Emas UBS");
  ok(ubs && ubs.external_symbol === "GLDUBS" && Number(ubs.price_divisor) === 1, "emas merek → GLDUBS / 1");

  // deposito & SBN: catatan jatuh tempo; tanpa harga otomatis
  await open();
  await p.click('[data-kind="deposit"]');
  await p.fill("#ia-name", "Deposito BRI"); await p.fill("#ia-amount", "10000000"); await p.fill("#ia-rate", "5");
  ok(/200\.000/.test(await p.locator('[data-testid="ia-interest"]').innerText()), "deposito 6 bln: bunga bersih Rp200.000");
  await p.click('button:has-text("12 bln")');
  ok(/400\.000/.test(await p.locator('[data-testid="ia-interest"]').innerText()), "deposito 12 bln: bunga bersih Rp400.000");
  await save();
  const dep = (await list()).holdings.find((h) => h.name === "Deposito BRI");
  ok(dep && /tenor 12 bulan/.test(dep.note) && dep.external_symbol == null, "deposito: catatan tenor, tanpa harga otomatis");
  await open();
  await p.click('[data-kind="bond"]');
  await p.fill("#ia-name", "sr021"); await p.fill("#ia-amount", "5000000"); await p.fill("#ia-rate", "6.5");
  await save();
  ok((await list()).holdings.some((h) => h.name === "SR021" && /kupon 6\.5%/.test(h.note)), "SBN: seri & kupon 6,5% tercatat");
  ok(Number((await list()).holdings.find((h) => h.symbol === "ETH").units) === 0.5, "desimal 0.5 terbaca 0,5 (bukan 5)");

  // halaman: ringkasan, alokasi, detail, ubah (sumber harga terdeteksi)
  await p.goto(BASE + "/investasi");
  await p.waitForSelector('[data-testid="inv-alloc"]');
  ok(true, "alokasi per jenis tampil");
  await p.click(`[data-holding="${bbca.id}"]`);
  await p.waitForSelector('[data-testid="inv-detail"]');
  ok(/Harga rata-rata/.test(await p.locator('[data-testid="inv-detail"]').innerText()), "detail aset: posisi & harga rata-rata");
  await p.click('[data-testid="inv-edit"]');
  await p.waitForSelector("#inv-idx", { timeout: 15000 }); // form mengisi sumber setelah efek berjalan
  ok((await p.inputValue("#inv-src")) === "idx" && (await p.inputValue("#inv-idx")) === "BBCA", "ubah: sumber harga & kode terdeteksi");
  await browser.close();
})();
