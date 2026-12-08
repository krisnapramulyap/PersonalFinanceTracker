// E2E Tahap 65: harga aset otomatis dari sumber terbuka (Frankfurter TIRUAN di :4012), nilai pasar, porsi portofolio, gagal-aman.
// Butuh server dengan: FX_API_BASE=http://localhost:4012
const { chromium } = require("playwright");
const http = require("node:http");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const today = new Date().toISOString().slice(0, 10);
const state = { down: false, calls: [] };
const mock = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:4012");
  state.calls.push(u.pathname + u.search);
  if (state.down) return res.writeHead(503).end();
  const base = u.searchParams.get("base");
  const rate = { XAU: 69055104, BTC: 893816644 }[base];
  if (u.pathname !== "/v2/rates" || !rate || u.searchParams.get("quotes") !== "IDR") return res.writeHead(404, { "content-type": "application/json" }).end("{}");
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify([{ date: today, base, quote: "IDR", rate }]));
});

(async () => {
  await new Promise((r) => mock.listen(4012, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "mkt"); await p.fill("#email", `mk${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await send("POST", "/api/accounts", { name: "Bibit", type: "investment", initial_balance: 0 })).json();
  const gold = await (await send("POST", "/api/investments", { account_id: acc.id, name: "Emas Antam", asset_type: "gold", units: 10, cost_basis: 20000000, market_value: 20000000, external_symbol: "xau", price_divisor: 31.1034768 })).json();
  const btc = await (await send("POST", "/api/investments", { account_id: acc.id, name: "Bitcoin", asset_type: "crypto", units: 0.001, cost_basis: 800000, market_value: 800000, external_symbol: "BTC" })).json();
  const manual = await (await send("POST", "/api/investments", { account_id: acc.id, name: "Reksa Dana", asset_type: "mutual_fund", units: 100, cost_basis: 1000000, market_value: 1100000 })).json();
  ok((await send("POST", "/api/investments", { account_id: acc.id, name: "X", cost_basis: 1, market_value: 1, external_symbol: "bad code!" })).status() === 400, "kode otomatis tidak valid ditolak");

  const before = await get("/api/investments");
  ok(before.holdings.find((h) => h.id === gold.id).external_symbol === "XAU", "kode disimpan huruf besar");

  // refresh berhasil
  const r = await (await send("POST", "/api/investments/refresh")).json();
  ok(r.updated === 2 && r.failed.length === 0 && r.source === "frankfurter", `refresh memperbarui 2 aset berkode (${JSON.stringify(r)})`);
  ok(state.calls.every((c) => c.startsWith("/v2/rates?base=") && c.endsWith("&quotes=IDR")) && state.calls.length === 2, "hanya memanggil /v2/rates sekali per kode");
  const after = await get("/api/investments");
  const g = after.holdings.find((h) => h.id === gold.id);
  const expectedGold = Math.round(10 * Math.round((69055104 / 31.1034768) * 1e4) / 1e4 * 100) / 100;
  ok(Math.abs(Number(g.market_value) - expectedGold) < 0.02 && g.price_source === "frankfurter" && g.valued_at === today, `emas: nilai = 10 gram x harga per gram (${g.market_value})`);
  ok(Math.abs(Number(after.holdings.find((h) => h.id === btc.id).market_value) - 893816.64) < 0.02, "BTC: 0,001 x kurs");
  const m = after.holdings.find((h) => h.id === manual.id);
  ok(Number(m.market_value) === 1100000 && m.price_source === null, "aset manual tidak tersentuh");
  const pct = after.holdings.reduce((s, h) => s + Number(h.allocation_pct || 0), 0);
  ok(Math.abs(pct - 100) < 0.1, `alokasi portofolio berjumlah 100% (${pct})`);
  ok(after.summary.share_of_net_worth > 0 && after.summary.share_of_net_worth <= 100, "porsi dari kekayaan bersih tersedia");
  const nw = await get("/api/net-worth");
  ok(Math.abs(Number(nw.investment.market_value) - Number(after.summary.market_value)) < 0.01, "kekayaan bersih memakai nilai pasar yang sama");

  // refresh dua kali pada hari sama: tidak menggandakan
  await send("POST", "/api/investments/refresh");
  ok((await get(`/api/investments/${gold.id}/prices`)).rows.length === 1, "satu harga per tanggal (tanpa duplikat)");

  // sumber gagal: aman, nilai terakhir bertahan
  state.down = true;
  const bad = await (await send("POST", "/api/investments/refresh")).json();
  ok(bad.updated === 0 && bad.failed.length === 2, "sumber mati: dilaporkan gagal, tidak ada yang berubah");
  state.down = false;
  ok(Number((await get("/api/investments")).holdings.find((h) => h.id === gold.id).market_value) === Number(g.market_value), "nilai terakhir bertahan saat sumber gagal");

  // harga manual menandai sumber manual
  await send("POST", `/api/investments/${gold.id}/prices`, { price: 2300000, as_of: today });
  const pr = (await get(`/api/investments/${gold.id}/prices`)).rows[0];
  ok(pr.source === "manual", "harga manual menimpa dan ditandai manual");

  // UI
  await p.goto(BASE + "/investasi");
  await p.waitForSelector('[data-testid="inv-list"]');
  ok(await p.locator('[data-testid="inv-refresh"]').count() === 1, "tombol Perbarui harga tampil (ada aset berkode)");
  ok(await p.locator('[data-testid="inv-share"]').count() === 1, "porsi kekayaan bersih tampil");
  await p.click('[data-testid="inv-refresh"]');
  await p.waitForFunction(() => document.body.innerText.includes("Frankfurter"), null, { timeout: 10000 });
  ok(true, "UI: refresh menampilkan sumber terbuka");

  await browser.close(); mock.close();
})().catch((e) => { console.error(e); process.exit(1); });
