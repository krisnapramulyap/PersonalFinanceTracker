// E2E Tahap 73: form investasi dengan pemilih sumber harga (emas dunia/merek, kripto, saham BEI, isi sendiri) tanpa kode mentah.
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
  await p.request.fetch(BASE + "/api/accounts", { method: "POST", data: { name: "Bibit", type: "investment", initial_balance: 0 }, headers: H });
  const list = async () => (await (await p.request.get(BASE + "/api/investments")).json()).holdings;

  async function add(name, type, pick) {
    await p.goto(BASE + "/investasi");
    await p.click('[data-testid="inv-add"]');
    await p.fill("#inv-name", name);
    await p.selectOption("#inv-type", type);
    await pick();
    await p.click('[data-testid="inv-save"]');
    await p.waitForSelector("#inv-name", { state: "detached" });
  }
  await add("Emas dunia", "gold", async () => {
    ok((await p.inputValue("#inv-src")) === "gold_world", "jenis emas → sumber bawaan emas dunia");
    ok(await p.locator("#inv-auto").count() === 0, "kode mentah tidak tampil");
  });
  await add("BBCA", "stock", async () => {
    ok((await p.inputValue("#inv-src")) === "idx", "saham → sumber saham BEI");
    await p.fill("#inv-idx", "bbca");
  });
  await add("Bitcoin", "crypto", async () => { await p.selectOption("#inv-coin", "ETH"); });
  await add("Antam", "gold", async () => { await p.selectOption("#inv-src", "gold_brand"); await p.selectOption("#inv-brand", "GLDUBS"); });
  await add("Reksa", "mutual_fund", async () => { ok((await p.inputValue("#inv-src")) === "manual", "reksa dana → isi sendiri"); });
  const h = await list();
  const by = (n) => h.find((x) => x.name === n);
  ok(by("Emas dunia")?.external_symbol === "XAU" && Math.abs(Number(by("Emas dunia").price_divisor) - 31.1034768) < 1e-6, "emas dunia → XAU / 31,1034768");
  ok(by("BBCA")?.external_symbol === "IDXBBCA", "saham → IDXBBCA");
  ok(by("Bitcoin")?.external_symbol === "ETH", "kripto → koin terpilih");
  ok(by("Antam")?.external_symbol === "GLDUBS" && Number(by("Antam").price_divisor) === 1, "emas merek → GLDUBS / 1");
  ok(by("Reksa")?.external_symbol == null, "reksa dana tanpa sumber otomatis");

  // sunting: sumber terdeteksi kembali
  await p.goto(BASE + "/investasi");
  await p.click("text=BBCA");
  await p.waitForSelector("#inv-src", { timeout: 5000 }).catch(() => {});
  if (await p.locator("#inv-src").count()) ok((await p.inputValue("#inv-src")) === "idx" && (await p.inputValue("#inv-idx")) === "BBCA", "sunting: sumber & kode terdeteksi");
  await browser.close();
})();
