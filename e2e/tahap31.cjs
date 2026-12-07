// E2E Tahap 31: halaman Tabungan baru: ringkasan datar, daftar bergaris, progressbar; alokasi bukan transaksi kas.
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
  await p.fill("#name", "tab"); await p.fill("#email", `tab${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  const g = await post("/api/savings", { name: "Liburan", target_amount: 2000000 });
  ok(g.ok(), "target tabungan 2.000.000");
  const id = (await g.json()).id;
  ok((await post(`/api/savings/${id}/moves`, { kind: "deposit", amount: 500000, client_ref: require("crypto").randomUUID() })).ok(), "setor 500.000");

  await p.goto(BASE + "/tabungan");
  await p.waitForSelector('[data-testid="sv-list"] li', { timeout: 15000 });
  ok(/500\.000/.test(await p.locator('[data-testid="sv-summary"]').innerText()), "ringkasan terkumpul 500.000");
  ok((await p.locator('[data-testid="sv-list"] [role=progressbar]').first().getAttribute("aria-valuenow")) === "25", "progres 25% aksesibel");
  ok(!/shadow-card/.test((await p.locator('[data-testid="sv-list"]').getAttribute("class")) || ""), "daftar tanpa kartu");
  const tx = await (await p.request.get(BASE + "/api/transactions")).json();
  ok(tx.total === 0, "setoran tabungan bukan transaksi kas");
  await p.locator('[data-testid="sv-list"] li button').first().click();
  await p.waitForSelector('[role="dialog"]', { timeout: 10000 });
  ok(/Liburan/.test(await p.locator('[role="dialog"]').innerText()), "detail target terbuka");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
