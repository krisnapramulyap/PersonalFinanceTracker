// E2E Tahap 72: harga buyback emas per merek (Emas API ID TIRUAN di :4014).
// Butuh server dengan: FX_API_BASE=http://localhost:4012 EMAS_API_BASE=http://localhost:4014 EMAS_API_KEY=ci-emas-key EMAS_CACHE_SECONDS=0
const { chromium } = require("playwright");
const http = require("node:http");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const state = { down: false, calls: [], fx: [] };
const gold = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:4014");
  state.calls.push({ path: u.pathname, weight: u.searchParams.get("weight"), key: req.headers["x-api-key"] });
  if (state.down) return res.writeHead(429).end();
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ status: "success", data: [
    { brand: "ANTAM", resource: "antam", weight: 1, sell_price: 2525000, buyback_price: 2350000, updated_at: "2026-01-05 08:00:00" },
  ] }));
});
const fx = http.createServer((req, res) => { state.fx.push(req.url); res.writeHead(404).end(); });

(async () => {
  await new Promise((r) => gold.listen(4014, r));
  await new Promise((r) => fx.listen(4012, r));
  const browser = await chromium.launch();
  const p = await (await browser.newContext()).newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "emas"); await p.fill("#email", `emas${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await send("POST", "/api/accounts", { name: "Emas", type: "investment", initial_balance: 0 })).json();
  const add = async (name, external_symbol) => (await send("POST", "/api/investments", { account_id: acc.id, name, asset_type: "gold", units: 5, cost_basis: 11000000, market_value: 11000000, external_symbol })).json();
  const antam = await add("Antam", "GLDANTAM");
  await add("UBS", "GLDUBS");

  const r = await (await send("POST", "/api/investments/refresh")).json();
  ok(r.updated === 1 && JSON.stringify(r.failed) === '["GLDUBS"]', `satu harga masuk, merek tanpa data dilaporkan (${JSON.stringify(r)})`);
  ok(state.calls.length === 1 && state.calls[0].path === "/api/prices" && state.calls[0].weight === "1", "satu panggilan untuk semua merek, pecahan 1 gram");
  ok(state.calls[0].key === "ci-emas-key", "kunci dikirim lewat header X-API-Key");
  ok(state.fx.length === 0, "emas bermerek tidak dikirim ke Frankfurter");
  const find = async () => (await get("/api/investments")).holdings.find((x) => x.id === antam.id);
  const h = await find();
  ok(Number(h.market_value) === 11750000 && h.price_source === "emas", `nilai = 5 gram x buyback 2.350.000 (${h.market_value})`);

  state.down = true;
  const bad = await (await send("POST", "/api/investments/refresh")).json();
  ok(bad.updated === 0 && bad.failed.length === 2, "kuota habis/sumber mati: dilaporkan gagal");
  ok(Number((await find()).market_value) === 11750000, "nilai terakhir bertahan");

  await browser.close(); gold.close(); fx.close();
})().catch((e) => { console.error(e); process.exit(1); });
