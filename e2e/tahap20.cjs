// E2E Tahap 20: anggota ruang (undang, setujui, izin per bagian, keluarkan, hapus ruang).
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function register(name) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(name + ": " + e.message));
    await page.goto(BASE + "/register");
    await page.fill("#name", name); await page.fill("#email", `${name}${stamp}@example.com`); await page.fill("#password", "rahasia123");
    await page.click("button[type=submit]");
    await page.waitForURL("**/dashboard");
    await page.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
    await page.keyboard.press("Escape");
    await page.waitForSelector('[data-testid="tour"]', { state: "detached" });
    return page;
  }
  const post = (p, url, data) => p.request.post(BASE + url, { data, headers: H });
  const del = (p, url, data) => p.request.delete(BASE + url, { data, headers: H });
  const patch = (p, url, data) => p.request.patch(BASE + url, { data, headers: H });
  const json = async (r) => r.json();

  const a = await register("pemilik");
  const b = await register("anggota");
  const bAccount = (await json(await b.request.get(BASE + "/api/workspaces"))).list[0].id;

  // A membuat ruang Bisnis dan mengisi satu transaksi
  const created = (await json(await post(a, "/api/workspaces", { name: "Toko Roti", kind: "business" }))).created;
  await post(a, "/api/workspaces/switch", { id: created.id });
  const ref = await json(await a.request.get(BASE + "/api/ref"));
  const inc = ref.categories.find((c) => c.kind === "income");
  await post(a, "/api/entries", { client_ref: crypto.randomUUID(), account_id: ref.accounts[0].id, category_id: inc.id, kind: "income", amount: 70000, description: "omzet toko roti", occurred_at: new Date().toISOString() });
  const ws = created.id;

  // validasi undangan
  ok((await post(a, `/api/workspaces/${ws}/members`, { email: `tidakada${stamp}@example.com` })).status() === 404, "undang email yang tidak terdaftar: 404");
  ok((await post(a, `/api/workspaces/${ws}/members`, { email: `pemilik${stamp}@example.com` })).status() === 404, "undang diri sendiri: 404");
  const perms = { transactions: "view", accounts: "view", budgets: "view", bills: "view", debts: "view", savings: "view", categories: "edit" };
  const inv = await post(a, `/api/workspaces/${ws}/members`, { email: `anggota${stamp}@example.com`, permissions: perms });
  ok(inv.status() === 201, "undang anggota: 201");
  ok((await post(a, `/api/workspaces/${ws}/members`, { email: `anggota${stamp}@example.com` })).status() === 409, "undang dua kali: 409");
  ok((await post(a, `/api/workspaces/${bAccount}/members`, { email: `anggota${stamp}@example.com` })).status() === 403, "tidak bisa mengundang ke ruang Pribadi (403)");

  // sebelum menyetujui: anggota belum punya akses
  ok((await post(b, "/api/workspaces/switch", { id: ws })).status() === 404, "belum disetujui: B tidak bisa membuka ruang (404)");
  ok((await b.request.get(BASE + `/api/workspaces/${ws}/members`)).status() === 404, "belum disetujui: B tidak bisa melihat anggota (404)");

  // B menyetujui lewat UI
  await b.goto(BASE + "/pengaturan/ruang");
  await b.waitForSelector('[data-testid="ws-invitation"]', { timeout: 15000 });
  ok(/Toko Roti/.test(await b.locator('[data-testid="ws-invitation"]').innerText()), "B melihat undangan ke ruang Toko Roti");
  await b.click('[data-testid="ws-accept"]');
  await b.waitForSelector('[data-testid="ws-card"]', { timeout: 15000 });
  ok(true, "B menyetujui; ruang muncul di Kelola ruang");

  // B memakai ruang: bisa lihat, tidak bisa ubah bagian 'view', tidak bisa fungsi pemilik
  ok((await post(b, "/api/workspaces/switch", { id: ws })).ok(), "B pindah ke ruang Toko Roti");
  const bt = await (await b.request.get(BASE + "/api/transactions")).text();
  ok(/omzet toko roti/.test(bt), "B melihat transaksi ruang");
  const bref = await json(await b.request.get(BASE + "/api/ref"));
  ok(bref.accounts[0].id === ref.accounts[0].id, "B memakai rekening milik ruang (bukan rekening Pribadinya)");
  const w1 = await post(b, "/api/entries", { client_ref: crypto.randomUUID(), account_id: bref.accounts[0].id, category_id: inc.id, kind: "income", amount: 1000, description: "tidak boleh", occurred_at: new Date().toISOString() });
  ok(w1.status() === 403, "B (hanya lihat transaksi) tidak bisa mencatat: 403");
  ok((await patch(b, "/api/preferences", { bills: false })).status() === 403, "B tidak bisa mengubah preferensi ruang (khusus pemilik): 403");
  ok((await post(b, `/api/workspaces/${ws}/members`, { email: `pemilik${stamp}@example.com` })).status() === 403, "B tidak bisa mengundang: 403");
  ok((await del(b, `/api/workspaces/${ws}`, { confirm: "Toko Roti" })).status() === 403, "B tidak bisa menghapus ruang: 403");
  const bm = (await json(await b.request.get(BASE + `/api/workspaces/${ws}/members`))).members;
  ok(bm.length === 2 && bm.every((m) => m.email === null), "B melihat daftar anggota tanpa email");

  // A mengubah izin: B boleh mencatat
  const up = await patch(a, `/api/workspaces/${ws}/members`, { memberId: bAccount, permissions: { ...perms, transactions: "edit" } });
  ok(up.ok(), "A mengubah izin B");
  const w2 = await post(b, "/api/entries", { client_ref: crypto.randomUUID(), account_id: bref.accounts[0].id, category_id: inc.id, kind: "income", amount: 2000, description: "dicatat anggota", occurred_at: new Date().toISOString() });
  ok(w2.ok(), "setelah izin 'bisa ubah': B bisa mencatat");
  const at = await (await a.request.get(BASE + "/api/transactions")).text();
  ok(/dicatat anggota/.test(at), "A melihat transaksi yang dicatat B");

  // keluarkan anggota
  ok((await del(a, `/api/workspaces/${ws}/members`, { memberId: bAccount })).ok(), "A mengeluarkan B");
  ok((await post(b, "/api/workspaces/switch", { id: ws })).status() === 404, "setelah dikeluarkan: B tidak bisa membuka ruang");
  const bs = await json(await b.request.get(BASE + "/api/workspaces"));
  ok(bs.list.length === 1 && bs.active.kind === "personal", "sesi B otomatis kembali ke Pribadi");
  const bt2 = await (await b.request.get(BASE + "/api/transactions")).text();
  ok(!/omzet toko roti/.test(bt2), "data ruang tidak lagi terbaca B");

  // undang lagi lalu B keluar sendiri
  await post(a, `/api/workspaces/${ws}/members`, { email: `anggota${stamp}@example.com` });
  ok((await post(b, `/api/workspaces/${ws}/respond`, { action: "accept" })).ok(), "B menerima undangan kedua");
  ok((await del(b, `/api/workspaces/${ws}/members`, { memberId: bAccount })).ok(), "B keluar sendiri dari ruang");
  ok((await del(a, `/api/workspaces/${ws}/members`, { memberId: (await json(await a.request.get(BASE + "/api/workspaces"))).list[0].id })).status() === 404, "pemilik tidak bisa 'keluar' (404)");

  // hapus ruang
  ok((await del(a, `/api/workspaces/${ws}`, { confirm: "salah" })).status() === 400, "hapus ruang dengan nama salah: 400");
  ok((await del(a, `/api/workspaces/${ws}`, { confirm: "Toko Roti" })).ok(), "hapus ruang dengan nama benar");
  const as = await json(await a.request.get(BASE + "/api/workspaces"));
  ok(as.list.length === 1 && as.active.kind === "personal", "setelah dihapus: A kembali ke Pribadi dan ruang hilang dari daftar");
  ok((await post(a, "/api/workspaces/switch", { id: ws })).status() === 404, "ruang yang dihapus tidak bisa dibuka lagi");

  ok(errors.length === 0, "tanpa error browser " + (errors.length ? "Error browser: [" + errors.join("|") + "]" : ""));
  await browser.close();
})().catch((e) => { console.log("GAGAL " + e.message); process.exit(1); });
