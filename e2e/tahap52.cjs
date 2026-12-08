// E2E Tahap 52: ubah/hapus transaksi saat offline → antrean → sinkron; konflik dengan perangkat lain → pilih versi sendiri / server.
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
  await p.fill("#name", "offedit"); await p.fill("#email", `oe${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const api = ctx.request;
  const post = (url, data) => api.post(BASE + url, { data, headers: H });
  const get = async (url) => (await api.get(BASE + url)).json();

  const acc = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).json();
  const ref = await get("/api/ref");
  const cat = ref.categories.find((c) => c.kind === "expense");
  const mk = async (desc, amount) => {
    await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount, account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual", description: desc });
    return (await get("/api/transactions?limit=20")).rows.find((t) => t.description === desc);
  };
  const row = async (id) => (await get("/api/transactions?limit=50")).rows.find((t) => t.id === id);
  const amountOf = async (id) => Number((await row(id))?.amount);
  const waitIdb = async (n) => { for (let i = 0; i < 30; i++) { if ((await idbCount()) === n) return true; await p.waitForTimeout(300); } return false; };
  const idbCount = () => p.evaluate(async () => {
    const dbs = await indexedDB.databases();
    const name = dbs.find((d) => d.name?.startsWith("sft-"))?.name;
    if (!name) return -1;
    return new Promise((res) => { const r = indexedDB.open(name); r.onsuccess = () => { const t = r.result.transaction("queue").objectStore("queue").count(); t.onsuccess = () => { r.result.close(); res(t.result); }; }; });
  });

  const t1 = await mk("Kopi offline", 20000);
  const t2 = await mk("Buku konflik", 50000);
  const t3 = await mk("Hapus offline", 10000);

  async function openEdit(desc) {
    await p.goto(BASE + "/transaksi");
    const r = p.locator("tr", { hasText: desc }).first();
    await r.waitFor();
    await r.click();
    await p.getByRole("button", { name: /Ubah|Edit/ }).first().click();
    await p.waitForSelector("#amount");
    await p.waitForTimeout(600); // versi baris dimuat
  }

  // 1) ubah saat offline → antrean → sinkron saat online
  await openEdit("Kopi offline");
  await ctx.setOffline(true);
  await p.fill("#amount", "25000");
  await p.getByRole("button", { name: /Simpan perubahan|Save changes/ }).click();
  await p.waitForFunction(() => /offline|Offline|menunggu|tersimpan/i.test(document.body.innerText));
  ok(await waitIdb(1), "perubahan offline masuk antrean lokal");
  ok((await amountOf(t1.id)) === 20000, "server belum berubah selama offline");
  await ctx.setOffline(false);
  await p.waitForFunction(async () => true);
  for (let i = 0; i < 40 && (await amountOf(t1.id)) !== 25000; i++) await p.waitForTimeout(500);
  ok((await amountOf(t1.id)) === 25000, "setelah online: perubahan tersinkron ke server");
  ok(await waitIdb(0), "antrean kosong setelah sinkron");

  // 2) hapus saat offline
  await p.goto(BASE + "/transaksi");
  const r3 = p.locator("tr", { hasText: "Hapus offline" }).first();
  await r3.waitFor(); await r3.click();
  await p.waitForTimeout(600);
  await ctx.setOffline(true);
  await p.getByRole("button", { name: /^Hapus$|^Delete$/ }).first().click();
  await p.getByRole("button", { name: /^Hapus$|^Delete$/ }).last().click();
  await p.waitForTimeout(800);
  ok(await waitIdb(1), "hapus offline masuk antrean");
  await ctx.setOffline(false);
  for (let i = 0; i < 40 && (await row(t3.id)); i++) await p.waitForTimeout(500);
  ok(!(await row(t3.id)), "setelah online: transaksi terhapus di server");

  // 3) konflik: ubah offline, sementara perangkat lain mengubah → pilih "versi server"
  await openEdit("Buku konflik");
  await ctx.setOffline(true);
  await p.fill("#amount", "60000");
  await p.getByRole("button", { name: /Simpan perubahan|Save changes/ }).click();
  await p.waitForTimeout(800);
  // perangkat lain (API tanpa halaman) mengubah lebih dulu
  const cur = await get(`/api/transactions/${t2.id}`);
  const other = await api.patch(BASE + `/api/transactions/${t2.id}`, { data: { account_id: acc.id, category_id: cat.id, amount: 70000, occurred_at: new Date().toISOString(), description: "Buku konflik", if_version: cur.version }, headers: H });
  ok(other.ok(), "perangkat lain mengubah ke 70.000");
  await ctx.setOffline(false);
  await p.waitForSelector('[data-testid="sync-badge"]');
  await p.waitForFunction(() => /bentrok|conflicting/i.test(document.querySelector('[data-testid="sync-badge"]')?.textContent ?? ""), null, { timeout: 40000 });
  ok(true, "badge sinkron menunjukkan perubahan bentrok");
  ok((await amountOf(t2.id)) === 70000, "server tetap 70.000 (tidak ditimpa diam-diam)");
  await p.click('[data-testid="sync-badge"]');
  await p.waitForSelector('[data-testid="conflict-item"]');
  const txt = await p.locator('[data-testid="conflict-item"]').innerText();
  ok(/60\.000/.test(txt) && /70\.000/.test(txt), "UI konflik menampilkan versi saya (60.000) dan server (70.000)");
  await p.click('[data-testid="conflict-server"]');
  await p.waitForFunction(() => !document.querySelector('[data-testid="conflict-item"]'));
  ok((await amountOf(t2.id)) === 70000 && (await waitIdb(0)), "pilih versi server: perubahan saya dibuang");

  // 4) konflik lagi → pilih "perubahan saya"
  await openEdit("Buku konflik");
  await ctx.setOffline(true);
  await p.fill("#amount", "65000");
  await p.getByRole("button", { name: /Simpan perubahan|Save changes/ }).click();
  await p.waitForTimeout(800);
  const cur2 = await get(`/api/transactions/${t2.id}`);
  await api.patch(BASE + `/api/transactions/${t2.id}`, { data: { account_id: acc.id, category_id: cat.id, amount: 80000, occurred_at: new Date().toISOString(), description: "Buku konflik", if_version: cur2.version }, headers: H });
  await ctx.setOffline(false);
  await p.waitForFunction(() => /bentrok|conflicting/i.test(document.querySelector('[data-testid="sync-badge"]')?.textContent ?? ""), null, { timeout: 40000 });
  await p.click('[data-testid="sync-badge"]');
  await p.click('[data-testid="conflict-mine"]');
  for (let i = 0; i < 40 && (await amountOf(t2.id)) !== 65000; i++) await p.waitForTimeout(500);
  ok((await amountOf(t2.id)) === 65000, "pilih perubahan saya: diterapkan atas versi server terbaru");
  ok(errors.length === 0, "tanpa error halaman: " + errors.join("|"));
  await browser.close();
})();
