// E2E Tahap 46: kontrol versi pada ubah transaksi (bentrok antar-perangkat → 409, bukan menimpa diam-diam).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "versi"); await p.fill("#email", `ver${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const accs = await (await p.request.get(BASE + "/api/ref")).json();
  const acc = (accs.accounts ?? [])[0];
  const cat = (accs.categories ?? []).find((c) => c.kind === "expense");
  const mk = await p.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), kind: "expense", amount: 10000, account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), description: "kopi", source: "manual" }, headers: H });
  ok(mk.ok(), "transaksi dibuat");
  const list = await (await p.request.get(BASE + "/api/transactions?limit=5")).json();
  const tx = list.rows[0];
  const body = (extra) => ({ account_id: acc.id, category_id: cat.id, amount: 12000, occurred_at: new Date().toISOString(), description: "kopi", ...extra });

  const v1 = (await (await p.request.get(BASE + `/api/transactions/${tx.id}`)).json()).version;
  ok(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v1), "GET mengembalikan versi baris");
  const a = await p.request.patch(BASE + `/api/transactions/${tx.id}`, { data: body({ if_version: v1 }), headers: H });
  ok(a.ok(), "ubah dengan versi yang cocok berhasil");
  const v2 = (await (await p.request.get(BASE + `/api/transactions/${tx.id}`)).json()).version;
  ok(v2 !== v1, "versi berubah setelah diubah");
  const b = await p.request.patch(BASE + `/api/transactions/${tx.id}`, { data: body({ amount: 13000, if_version: v1 }), headers: H });
  ok(b.status() === 409, "ubah dengan versi usang ditolak 409");
  ok(/perangkat lain/.test((await b.json()).error), "pesan jelas untuk pengguna");
  const after = await (await p.request.get(BASE + "/api/transactions?limit=5")).json();
  ok(Number(after.rows.find((r) => r.id === tx.id).amount) === 12000, "data tidak tertimpa");
  const c = await p.request.patch(BASE + `/api/transactions/${tx.id}`, { data: body({ amount: 14000 }), headers: H });
  ok(c.ok(), "tanpa if_version tetap berfungsi (kompatibel klien lama)");
  const nf = await p.request.patch(BASE + `/api/transactions/${crypto.randomUUID()}`, { data: body({ if_version: v1 }), headers: H });
  ok(nf.status() === 404, "transaksi tidak ada tetap 404 (bukan 409)");

  // UI: buka form ubah, perangkat lain mengubah, simpan → ditolak dan data segar dimuat
  await p.goto(BASE + "/transaksi");
  await p.locator('tr:has-text("kopi"):visible').first().waitFor({ timeout: 15000 });
  await p.locator('tr:has-text("kopi"):visible').first().click();
  await p.click('button:has-text("Ubah")');
  await p.waitForSelector('[role=dialog] input[inputmode="numeric"]');
  await p.waitForTimeout(800); // versi diambil saat form dibuka
  const vNow = (await (await p.request.get(BASE + `/api/transactions/${tx.id}`)).json()).version;
  await p.request.patch(BASE + `/api/transactions/${tx.id}`, { data: body({ amount: 15000, if_version: vNow }), headers: H });
  await p.fill('[role=dialog] input[inputmode="numeric"]', "99000");
  await p.click('[role=dialog] button:has-text("Simpan")');
  await p.waitForSelector("text=diubah di perangkat lain", { timeout: 10000 }).then(() => ok(true, "UI menampilkan peringatan bentrok"), () => ok(false, "UI tidak menampilkan peringatan"));
  const fin = await (await p.request.get(BASE + "/api/transactions?limit=5")).json();
  ok(Number(fin.rows.find((r) => r.id === tx.id).amount) === 15000, "perubahan perangkat lain tidak ditimpa dari UI");

  ok(errors.length === 0, "tanpa error halaman" + (errors.length ? ": " + errors.join("; ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
