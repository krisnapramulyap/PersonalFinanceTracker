// E2E Tahap 34: halaman Laporan baru: KPI datar, bagian tanpa kartu, angka sesuai transaksi.
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "lap"); await p.fill("#email", `lap${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = ref.accounts[0];
  const send = (kind, amount, cat) => p.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), kind, amount, account_id: acc.id, category_id: cat, occurred_at: new Date().toISOString(), source: "manual" }, headers: H });
  ok((await send("income", 3000000, ref.categories.find((c) => c.kind === "income").id)).ok(), "pemasukan 3.000.000");
  ok((await send("expense", 1000000, ref.categories.find((c) => c.kind === "expense").id)).ok(), "pengeluaran 1.000.000");

  await p.goto(BASE + "/laporan");
  await p.waitForSelector('[data-testid="rp-kpi"]', { timeout: 15000 });
  const kpi = await p.locator('[data-testid="rp-kpi"]').innerText();
  ok(/3\.000\.000/.test(kpi) && /1\.000\.000/.test(kpi), "KPI pemasukan & pengeluaran benar");
  ok(/2\.000\.000/.test(kpi), "selisih 2.000.000");
  ok(!/shadow-card/.test((await p.locator('[data-testid="rp-kpi"]').getAttribute("class")) || ""), "KPI tanpa kartu");
  ok((await p.getByRole("button", { name: /CSV/ }).count()) === 1 && (await p.getByRole("button", { name: /PDF/ }).count()) === 1, "tombol ekspor tetap ada");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
