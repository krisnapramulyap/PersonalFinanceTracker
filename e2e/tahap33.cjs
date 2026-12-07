// E2E Tahap 33: halaman Tagihan & Langganan baru: ringkasan datar, daftar bergaris, progressbar cicilan.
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
  await p.fill("#name", "tgh"); await p.fill("#email", `tgh${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  const due = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  ok((await post("/api/bills", { name: "Cicilan Motor", bill_type: "other", amount: 750000, next_due_date: due, frequency: "monthly", total_installments: 10, paid_installments: 4 })).ok(), "tagihan cicilan 4/10");
  ok((await post("/api/subscriptions", { name: "Streaming", amount: 60000, period: "monthly", next_payment_date: due })).ok(), "langganan 60.000/bulan");

  await p.goto(BASE + "/tagihan");
  await p.waitForSelector('[data-testid="bl-list"] li', { timeout: 15000 });
  ok(/750\.000/.test(await p.locator('[data-testid="bl-summary"]').innerText()), "ringkasan tagihan 750.000");
  ok((await p.locator('[data-testid="bl-list"] [role=progressbar]').first().getAttribute("aria-valuenow")) === "40", "cicilan 40% aksesibel");
  ok(!/shadow-card/.test((await p.locator('[data-testid="bl-list"] li').first().getAttribute("class")) || ""), "tagihan tanpa kartu");

  await p.goto(BASE + "/langganan");
  await p.waitForSelector('[data-testid="sb-list"] li', { timeout: 15000 });
  ok(/60\.000/.test(await p.locator('[data-testid="sb-summary"]').innerText()), "ringkasan langganan 60.000/bulan");
  ok(/720\.000/.test(await p.locator('[data-testid="sb-summary"]').innerText()), "per tahun 720.000");
  ok(/Streaming/.test(await p.locator('[data-testid="sb-list"]').innerText()), "langganan di daftar");
  const tx = await (await p.request.get(BASE + "/api/transactions")).json();
  ok(tx.total === 0, "tagihan/langganan belum dibayar bukan transaksi");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
