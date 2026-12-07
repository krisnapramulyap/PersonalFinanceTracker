// E2E Tahap 39: layar offline menampilkan data terakhir (baca-saja, bercap waktu), terhapus saat keluar.
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: "allow" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "ofl"); await p.fill("#email", `ofl${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const post = (u, d) => p.request.post(BASE + u, { data: d, headers: H });
  ok((await post("/api/accounts", { name: "Bank Offline", type: "bank", initial_balance: 2500000 })).ok(), "rekening 2.500.000");
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = ref.accounts.find((a) => a.name === "Bank Offline");
  ok((await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 40000, account_id: acc.id, category_id: ref.categories.find((c) => c.kind === "expense").id, occurred_at: new Date().toISOString(), description: "Makan Offline", source: "manual" })).ok(), "pengeluaran 40.000");

  await p.goto(BASE + "/dashboard");
  await p.waitForSelector('[data-testid="net-worth"]', { timeout: 15000 });
  await p.waitForFunction(async () => {
    const id = localStorage.getItem("sft-last-data-id"); if (!id) return false;
    return await new Promise((res) => { const r = indexedDB.open("sft-" + id); r.onsuccess = () => { try { const g = r.result.transaction("cache").objectStore("cache").get("snap:dashboard"); g.onsuccess = () => res(!!g.result); g.onerror = () => res(false); } catch { res(false); } }; r.onerror = () => res(false); });
  }, null, { timeout: 20000 });
  ok(true, "cuplikan tersimpan di IndexedDB");
  await p.waitForTimeout(1000); // SW siap

  await ctx.setOffline(true);
  await p.goto(BASE + "/dashboard").catch(() => {});
  await p.waitForSelector('[data-testid="offline-snapshot"]', { timeout: 15000 });
  const snap = await p.locator('[data-testid="offline-snapshot"]').innerText();
  ok(/2\.460\.000/.test(snap), "saldo terakhir 2.460.000 tampil offline");
  ok(/Makan Offline/.test(snap), "transaksi terakhir tampil offline");
  ok(/Diperbarui/.test(snap) && /bukan kondisi terbaru/.test(snap), "bercap waktu dan diberi label bukan terbaru");
  await ctx.setOffline(false);

  // halaman offline mengalihkan sendiri ke /dashboard saat online; hindari balapan dengan goto
  await p.goto(BASE + "/dashboard").catch(() => {});
  await p.waitForURL("**/dashboard", { timeout: 15000 });
  // keluar menghapus cuplikan
  await p.waitForSelector('[data-testid="net-worth"]', { timeout: 15000 });
  await p.setViewportSize({ width: 1200, height: 900 });
  await p.locator('button[aria-label="Keluar"]:visible').first().click();
  await p.waitForURL("**/login");
  const left = await p.evaluate(() => localStorage.getItem("sft-last-data-id"));
  ok(left === null, "penanda pengguna dihapus saat keluar");
  await ctx.setOffline(true);
  await p.goto(BASE + "/dashboard").catch(() => {});
  await p.waitForTimeout(1500);
  ok((await p.locator('[data-testid="offline-snapshot"]').count()) === 0, "setelah keluar tidak ada data keuangan di layar offline");
  await ctx.setOffline(false);
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
