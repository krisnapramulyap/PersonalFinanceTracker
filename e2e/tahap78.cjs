// E2E Tahap 78: filter "tanpa kategori" untuk pengingat iPhone — hanya pemasukan/pengeluaran biasa yang kehilangan kategorinya.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "kat"); await p.fill("#email", `kat${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  const r = ctx.request;
  const post = (url, data) => r.post(BASE + url, { data, headers: H });
  const total = async () => (await (await r.get(BASE + "/api/transactions?uncategorized=1&limit=1")).json()).total;

  const acc = await (await post("/api/accounts", { name: "Kas", type: "bank", initial_balance: 500000 })).json();
  const keep = await (await post("/api/categories", { name: "Tetap", kind: "expense" })).json();
  const gone = await (await post("/api/categories", { name: "Akan hilang", kind: "expense" })).json();
  const entry = (category, description) => post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 1000, account_id: acc.id, category_id: category.id, occurred_at: new Date().toISOString(), source: "manual", description });
  await entry(keep, "berkategori");
  await entry(gone, "jadi tanpa kategori");
  ok((await total()) === 0, "semua transaksi berkategori: tidak ada yang tanpa kategori");

  ok((await r.delete(BASE + `/api/categories/${gone.id}`, { headers: H })).ok(), "kategori dihapus");
  const page = await (await r.get(BASE + "/api/transactions?uncategorized=1&limit=10")).json();
  ok(page.total === 1 && page.rows.length === 1 && page.rows[0].description === "jadi tanpa kategori", "hanya transaksi yang kehilangan kategori yang terhitung");
  ok(!JSON.stringify(page).includes("berkategori\""), "transaksi berkategori tidak ikut");

  const anon = await browser.newContext();
  ok((await anon.request.get(BASE + "/api/transactions?uncategorized=1")).status() === 401, "tanpa sesi: 401");
  await browser.close();
})();
