// E2E Tahap 32: halaman Utang/Piutang baru: ringkasan datar, daftar bergaris, progressbar; sisa tetap benar.
const { chromium } = require("playwright");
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
  await p.fill("#name", "utg"); await p.fill("#email", `utg${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  ok((await post("/api/debts", { direction: "payable", person_name: "Budi", amount: 800000 })).ok(), "utang ke Budi 800.000");
  ok((await post("/api/debts", { direction: "receivable", person_name: "Sari", amount: 300000 })).ok(), "piutang Sari 300.000");

  await p.goto(BASE + "/utang-piutang");
  await p.waitForSelector('[data-testid="dt-list"] li', { timeout: 15000 });
  const sum = await p.locator('[data-testid="dt-summary"]').innerText();
  ok(/800\.000/.test(sum), "ringkasan utang 800.000");
  ok(/Budi/.test(await p.locator('[data-testid="dt-list"]').innerText()), "Budi di daftar");
  ok((await p.locator('[data-testid="dt-list"] [role=progressbar]').first().getAttribute("aria-valuenow")) === "0", "progres bayar 0%");
  ok(!/shadow-card/.test((await p.locator('[data-testid="dt-list"] button').first().getAttribute("class")) || ""), "baris tanpa kartu");
  const tx = await (await p.request.get(BASE + "/api/transactions")).json();
  ok(tx.total === 0, "utang tanpa rekening bukan transaksi kas");
  await p.locator('[data-testid="dt-list"] li button').first().click();
  await p.waitForSelector('[role="dialog"]', { timeout: 10000 });
  ok(/Budi/.test(await p.locator('[role="dialog"]').innerText()), "detail utang terbuka");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
