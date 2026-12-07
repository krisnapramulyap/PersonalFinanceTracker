// E2E Tahap 29: detail rekening baru: kepala datar, Pocket, riwayat bertanda dengan warna transfer.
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
  await p.fill("#name", "det"); await p.fill("#email", `det${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  ok((await post("/api/accounts", { name: "Bank A", type: "bank", initial_balance: 1000000 })).ok(), "rekening A");
  ok((await post("/api/accounts", { name: "Bank B", type: "bank", initial_balance: 0 })).ok(), "rekening B");
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const A = ref.accounts.find((a) => a.name === "Bank A"), B = ref.accounts.find((a) => a.name === "Bank B");
  ok((await post("/api/pockets", { account_id: A.id, name: "Darurat", initial_amount: 200000 })).ok(), "Pocket 200.000");
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", amount: 50000, account_id: A.id, to_account_id: B.id, occurred_at: new Date().toISOString(), source: "manual" })).ok(), "transfer 50.000");

  await p.goto(BASE + `/rekening/${A.id}`);
  await p.waitForSelector('[data-testid="acc-detail-history"] li', { timeout: 15000 });
  ok((await p.locator('[data-testid="acc-detail-head"]').count()) === 1, "kepala datar tanpa kartu");
  ok(/Darurat/.test(await p.locator('[data-testid="acc-detail-pockets"]').innerText()), "Pocket tampil");
  ok(/950\.000/.test(await p.locator('[data-testid="acc-detail-head"]').innerText()), "saldo 950.000 (Pocket bukan tambahan)");
  const amt = p.locator('[data-testid="acc-detail-history"] li p.tabular').first();
  ok(/−Rp\s?50\.000/.test(await amt.innerText()), "transfer keluar bertanda −");
  ok(/text-transfer/.test(await amt.getAttribute("class")), "transfer berwarna token transfer");
  await p.setViewportSize({ width: 1100, height: 800 });
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
