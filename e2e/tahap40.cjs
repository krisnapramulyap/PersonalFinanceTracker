// E2E Tahap 40: kartu kredit: tagihan berjalan, disisihkan, belum disisihkan, cakupan, riwayat. Penyisihan bukan pembayaran.
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "kk"); await p.fill("#email", `kk${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  const json = async (r) => r.json();
  ok((await post("/api/accounts", { name: "Bank KK", type: "bank", initial_balance: 5000000 })).ok(), "rekening bank 5.000.000");
  ok((await post("/api/accounts", { name: "Kartu KK", type: "credit", initial_balance: 0 })).ok(), "kartu kredit");
  const ref = await json(await p.request.get(BASE + "/api/ref"));
  const bank = ref.accounts.find((a) => a.name === "Bank KK"), cc = ref.accounts.find((a) => a.name === "Kartu KK");
  const cat = ref.categories.find((c) => c.kind === "expense").id;
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 1000000, account_id: cc.id, category_id: cat, occurred_at: new Date().toISOString(), description: "Belanja kartu", source: "manual" })).ok(), "belanja kartu 1.000.000");
  const r1 = await json(await post("/api/reservations", { credit_account_id: cc.id, source_account_id: bank.id, amount: 400000 }));
  ok(!!r1.id, "disisihkan 400.000");
  const r2 = await json(await post("/api/reservations", { credit_account_id: cc.id, source_account_id: bank.id, amount: 100000 }));
  ok((await p.request.delete(BASE + `/api/reservations/${r2.id}`, { headers: H })).ok(), "penyisihan 100.000 dilepas");

  await p.goto(BASE + `/rekening/${cc.id}`);
  await p.waitForSelector('[data-testid="cc-funding"]', { timeout: 15000 });
  await p.waitForFunction(() => /400\.000/.test(document.querySelector('[data-testid="cc-reserved"]')?.innerText ?? ""), null, { timeout: 15000 });
  ok(/1\.000\.000/.test(await p.locator('[data-testid="cc-outstanding"]').innerText()), "tagihan berjalan 1.000.000");
  ok(/600\.000/.test(await p.locator('[data-testid="cc-unreserved"]').innerText()), "belum disisihkan 600.000");
  ok(/40%/.test(await p.locator('[data-testid="cc-coverage"]').innerText()), "cakupan 40%");
  ok((await p.locator('[data-testid="cc-funding"] [role=progressbar]').getAttribute("aria-valuenow")) === "40", "progressbar 40%");
  ok(/Dilepas/.test(await p.locator('[data-testid="cc-history"]').innerText()), "riwayat memuat penyisihan yang dilepas");

  // penyisihan bukan pembayaran: saldo bank tetap 5.000.000, tagihan kartu tetap 1.000.000
  const ref2 = await json(await p.request.get(BASE + "/api/ref"));
  ok(Number(ref2.accounts.find((a) => a.id === bank.id).balance) === 5000000, "saldo bank tetap 5.000.000");
  ok(Number(ref2.accounts.find((a) => a.id === cc.id).balance) === -1000000, "tagihan kartu tetap 1.000.000");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
