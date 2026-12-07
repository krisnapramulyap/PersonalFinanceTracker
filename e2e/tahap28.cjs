// E2E Tahap 28: halaman Transaksi baru: filter datar, daftar bergaris, nominal bertanda, perilaku data tetap.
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
  await p.fill("#name", "trx"); await p.fill("#email", `trx${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = ref.accounts[0];
  const food = ref.categories.find((c) => c.kind === "expense").id;
  const sal = ref.categories.find((c) => c.kind === "income").id;
  const send = (kind, amount, category_id, description) => p.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), kind, amount, account_id: acc.id, category_id, occurred_at: new Date().toISOString(), description, source: "manual" }, headers: H });
  ok((await send("expense", 25000, food, "Kopi uji")).ok(), "pengeluaran 25.000");
  ok((await send("income", 100000, sal, "Gaji uji")).ok(), "pemasukan 100.000");

  await p.goto(BASE + "/transaksi");
  await p.waitForSelector('[data-testid="tx-list"] li', { timeout: 15000 });
  ok((await p.locator('[data-testid="tx-filters"]').count()) === 1, "filter ada (tanpa kartu)");
  ok(!/shadow-card/.test((await p.locator('[data-testid="tx-list"] ul').first().getAttribute("class")) || ""), "daftar tanpa bayangan kartu");
  ok(/2 transaksi/.test(await p.locator('[data-testid="tx-count"]').innerText()), "jumlah 2 transaksi");
  const list = await p.locator('[data-testid="tx-list"]').innerText();
  ok(/\+Rp\s?100\.000/.test(list) && /−Rp\s?25\.000/.test(list), "nominal bertanda + dan −");

  ok((await p.locator('button[aria-pressed="true"]').count()) >= 2, "chip aktif menandai aria-pressed");
  await p.getByRole("button", { name: "Pengeluaran", exact: true }).click();
  await p.waitForFunction(() => /1 transaksi/.test(document.querySelector('[data-testid="tx-count"]')?.innerText ?? ""), null, { timeout: 15000 });
  ok(!/Gaji uji/.test(await p.locator('[data-testid="tx-list"]').innerText()), "filter Pengeluaran menyembunyikan pemasukan");

  await p.getByRole("button", { name: "Semua", exact: true }).first().click();
  await p.fill('input[aria-label="Cari transaksi"]', "Gaji");
  await p.waitForFunction(() => /1 transaksi/.test(document.querySelector('[data-testid="tx-count"]')?.innerText ?? ""), null, { timeout: 15000 });
  ok(/Gaji uji/.test(await p.locator('[data-testid="tx-list"]').innerText()), "pencarian tetap berfungsi");

  await p.locator('[data-testid="tx-list"] li button').first().click();
  await p.waitForSelector('[role="dialog"]', { timeout: 10000 });
  ok(/Gaji uji/.test(await p.locator('[role="dialog"]').innerText()), "detail transaksi terbuka");
  await p.keyboard.press("Escape");

  await p.setViewportSize({ width: 1100, height: 800 });
  await p.fill('input[aria-label="Cari transaksi"]', "");
  await p.waitForSelector('[data-testid="tx-table"] tbody tr', { timeout: 15000 });
  ok((await p.locator('[data-testid="tx-table"]').isVisible()), "tabel tampil di desktop");

  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
