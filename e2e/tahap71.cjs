// E2E Tahap 71: harga saham BEI otomatis (IDX Edge TIRUAN di :4013).
// Butuh server dengan: FX_API_BASE=http://localhost:4012 IDX_API_BASE=http://localhost:4013 IDX_API_KEY=ci-idx-key
const { chromium } = require("playwright");
const http = require("node:http");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const state = { down: false, calls: [], fx: [] };
const idx = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:4013");
  state.calls.push({ path: u.pathname, codes: u.searchParams.get("codes"), key: req.headers["x-api-key"] });
  if (state.down) return res.writeHead(429).end();
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ count: 1, stocks: { BBCA: { code: "BBCA", last_price: 6225 } } }));
});
const fx = http.createServer((req, res) => { state.fx.push(req.url); res.writeHead(404).end(); });

(async () => {
  await new Promise((r) => idx.listen(4013, r));
  await new Promise((r) => fx.listen(4012, r));
  const browser = await chromium.launch();
  const p = await (await browser.newContext()).newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "idx"); await p.fill("#email", `idx${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await send("POST", "/api/accounts", { name: "RDN", type: "investment", initial_balance: 0 })).json();
  const add = async (name, external_symbol) => (await send("POST", "/api/investments", { account_id: acc.id, name, asset_type: "stock", symbol: name, units: 500, cost_basis: 2500000, market_value: 2500000, external_symbol })).json();
  const bbca = await add("BBCA", "IDXBBCA");
  await add("ZZZZ", "IDXZZZZ");

  const r = await (await send("POST", "/api/investments/refresh")).json();
  ok(r.updated === 1 && JSON.stringify(r.failed) === '["ZZZZ"]', `satu harga masuk, kode tak dikenal dilaporkan (${JSON.stringify(r)})`);
  ok(state.calls.length === 1 && state.calls[0].path === "/api/price/list" && state.calls[0].codes.split(",").sort().join() === "BBCA,ZZZZ", "satu panggilan batch berisi kode saham saja");
  ok(state.calls[0].key === "ci-idx-key", "kunci dikirim lewat header X-API-Key");
  ok(state.fx.length === 0, "saham tidak dikirim ke Frankfurter");
  const h = (await get("/api/investments")).holdings.find((x) => x.id === bbca.id);
  ok(Number(h.market_value) === 3112500 && h.price_source === "idx", `nilai = 500 lembar x 6.225 (${h.market_value})`);

  // penghemat kuota: BBCA baru saja disinkronkan, jadi tidak dipanggil lagi; hanya ZZZZ (belum pernah berhasil) yang dicoba
  const before = state.calls.length;
  const again = await (await send("POST", "/api/investments/refresh")).json();
  ok(again.throttled === 1 && state.calls.length === before + 1 && state.calls[before].codes === "ZZZZ", `aset yang baru disinkronkan dilewati tanpa memanggil sumber (${JSON.stringify(again)})`);

  state.down = true;
  const bad = await (await send("POST", "/api/investments/refresh")).json();
  ok(bad.updated === 0 && JSON.stringify(bad.failed) === '["ZZZZ"]' && bad.throttled === 1, "kuota habis/sumber mati: yang dicoba dilaporkan gagal, yang dilewati tidak");
  ok(Number((await get("/api/investments")).holdings.find((x) => x.id === bbca.id).market_value) === 3112500, "nilai terakhir bertahan");

  await browser.close(); idx.close(); fx.close();
})().catch((e) => { console.error(e); process.exit(1); });
