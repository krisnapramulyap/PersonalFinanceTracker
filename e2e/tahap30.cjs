// E2E Tahap 30: halaman Anggaran baru: ringkasan datar, daftar bergaris, progressbar aksesibel.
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
  await p.fill("#name", "ang"); await p.fill("#email", `ang${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  ok((await post("/api/accounts", { name: "Bank", type: "bank", initial_balance: 5000000 })).ok(), "rekening");
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = ref.accounts[0];
  const cat = ref.categories.filter((c) => c.kind === "expense")[0];
  const month = new Date().toISOString().slice(0, 7);
  ok((await post("/api/budgets", { category_id: cat.id, month, amount: 1000000 })).ok(), "anggaran 1.000.000");
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 400000, account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual" })).ok(), "pengeluaran 400.000");

  await p.goto(BASE + "/anggaran");
  await p.waitForSelector('[data-testid="bg-list"] li', { timeout: 15000 });
  ok(!/shadow-card/.test((await p.locator('[data-testid="bg-summary"]').getAttribute("class")) || ""), "ringkasan datar tanpa kartu");
  ok(/400\.000/.test(await p.locator('[data-testid="bg-summary"]').innerText()), "ringkasan terpakai 400.000");
  const bar = p.locator('[data-testid="bg-list"] [role=progressbar]').first();
  ok((await bar.getAttribute("aria-valuenow")) === "40", "progressbar 40% aksesibel");
  await p.locator('[data-testid="bg-list"] li button').first().click();
  await p.waitForSelector('[role="dialog"]', { timeout: 10000 });
  ok(true, "mengetuk anggaran membuka form sunting");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
