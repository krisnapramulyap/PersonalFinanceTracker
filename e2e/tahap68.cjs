// E2E Tahap 68: log aktivitas ruang bersama (pelaku, ringkasan, pribadi tidak mencatat, isolasi, UI).
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  async function register(name) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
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
  const json = async (r) => r.json();
  const get = async (p, url) => json(await p.request.get(BASE + url));

  const a = await register("pemilik"), b = await register("anggota");
  // ruang pribadi: tidak mencatat
  const refA = await get(a, "/api/ref");
  await post(a, "/api/entries", { client_ref: crypto.randomUUID(), account_id: refA.accounts[0].id, category_id: refA.categories.find((c) => c.kind === "expense").id, kind: "expense", amount: 11000, description: "pribadi", occurred_at: new Date().toISOString() });
  ok((await get(a, "/api/workspace-activity")).items.length === 0, "ruang pribadi tanpa anggota: log kosong");

  const created = (await json(await post(a, "/api/workspaces", { name: "Toko Roti", kind: "shared" }))).created;
  await post(a, "/api/workspaces/switch", { id: created.id });
  const ws = created.id;
  const ref = await get(a, "/api/ref");
  const exp = ref.categories.find((c) => c.kind === "expense");
  const entry = (p, amount, desc) => post(p, "/api/entries", { client_ref: crypto.randomUUID(), account_id: ref.accounts[0].id, category_id: exp.id, kind: "expense", amount, description: desc, occurred_at: new Date().toISOString() });
  await entry(a, 5000, "sebelum anggota");
  ok((await get(a, "/api/workspace-activity")).items.length === 0, "ruang tanpa anggota aktif: belum mencatat");

  await post(a, `/api/workspaces/${ws}/members`, { email: `anggota${stamp}@example.com` });
  await b.goto(BASE + "/pengaturan/ruang");
  await b.waitForSelector('[data-testid="ws-invitation"]', { timeout: 15000 });
  await b.click('[data-testid="ws-accept"]');
  await b.waitForSelector('[data-testid="ws-card"]', { timeout: 15000 });
  await post(b, "/api/workspaces/switch", { id: ws });

  const r1 = await entry(b, 25000, "kopi dari B");
  const txId = (await json(r1)).id;
  await entry(a, 9000, "gula dari A");
  const log = await get(a, "/api/workspace-activity");
  ok(log.items.length === 2, `dua aktivitas tercatat setelah anggota aktif (${log.items.length})`);
  const byB = log.items.find((i) => i.summary.description === "kopi dari B");
  const byA = log.items.find((i) => i.summary.description === "gula dari A");
  ok(byB && byB.actor_name === "anggota" && byB.action === "insert" && byB.entity === "transaction" && Number(byB.summary.amount) === 25000, "tindakan B tercatat atas nama B dengan nominal");
  ok(byA && byA.actor_name === "pemilik", "tindakan pemilik tercatat atas namanya");
  ok(log.items[0].created_at >= log.items[1].created_at, "terbaru dulu");

  const bLog = await get(b, "/api/workspace-activity");
  ok(bLog.items.length === 2, "anggota juga bisa membaca log ruang");
  const page1 = await get(a, "/api/workspace-activity?limit=1");
  ok(page1.items.length === 1 && page1.next, "paginasi: halaman pertama punya penanda berikutnya");
  const page2 = await get(a, `/api/workspace-activity?limit=1&before=${page1.next}`);
  ok(page2.items.length === 1 && page2.next === null && page2.items[0].id !== page1.items[0].id, "paginasi: halaman kedua");

  // pengguna di luar ruang tidak melihat log
  const c = await register("luar");
  ok((await get(c, "/api/workspace-activity")).items.length === 0, "pengguna lain tidak melihat log ruang");

  // UI
  await a.goto(BASE + "/pengaturan/ruang");
  await a.waitForSelector('[data-testid="activity-log"]', { timeout: 15000 });
  await a.waitForSelector('[data-testid="activity-item"]');
  const text = await a.locator('[data-testid="activity-log"]').innerText();
  ok(/anggota/.test(text) && /kopi dari B/.test(text), "UI: log menampilkan pelaku dan ringkasan");
  void txId;
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
