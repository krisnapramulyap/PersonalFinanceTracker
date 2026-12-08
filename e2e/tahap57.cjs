// E2E Tahap 57: subkategori (satu tingkat, jenis sama, backup) + riwayat penyesuaian saldo.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "sub"); await p.fill("#email", `sc${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const patch = (url, data) => p.request.patch(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const parent = await (await post("/api/categories", { name: "Ngopi Induk", kind: "expense" })).json();
  const child = await post("/api/categories", { name: "Kopi Susu", kind: "expense", parent_id: parent.id });
  ok(child.ok(), "subkategori dibuat");
  const childId = (await child.json()).id;
  ok((await post("/api/categories", { name: "Cucu", kind: "expense", parent_id: childId })).status() === 400, "tidak boleh bertingkat dua");
  const inc = await (await post("/api/categories", { name: "Induk Pemasukan", kind: "income" })).json();
  ok((await post("/api/categories", { name: "Salah Jenis", kind: "expense", parent_id: inc.id })).status() === 400, "induk harus berjenis sama");
  ok((await patch(`/api/categories/${parent.id}`, { name: "Ngopi Induk", icon: "circle", color: "#64748b", parent_id: parent.id })).status() === 400, "tidak boleh jadi induk sendiri");
  const other = await (await post("/api/categories", { name: "Lain Induk", kind: "expense" })).json();
  ok((await patch(`/api/categories/${parent.id}`, { name: "Ngopi Induk", icon: "circle", color: "#64748b", parent_id: other.id })).status() === 400, "induk yang punya anak tidak bisa jadi anak");
  const ref = await get("/api/ref");
  ok(ref.categories.find((c) => c.id === childId)?.parent_id === parent.id, "/api/ref memuat parent_id");

  // UI: daftar kategori menampilkan anak menjorok
  await p.goto(BASE + "/pengaturan/kategori");
  await p.waitForSelector('[data-testid="cat-child"]');
  ok((await p.locator('[data-testid="cat-child"]').filter({ hasText: "Kopi Susu" }).count()) === 1, "UI: subkategori tampil di bawah induk");

  // dipakai di transaksi, backup & pulih menjaga hubungan
  const acc = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 500000 })).json();
  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 20000, account_id: acc.id, category_id: childId, occurred_at: new Date().toISOString(), source: "manual" });
  const bk = await (await p.request.get(BASE + "/api/backup")).json();
  const rs = await p.request.post(BASE + "/api/backup/restore?confirm=replace", { data: bk, headers: { ...H, "content-type": "application/json" } });
  ok(rs.ok(), "pulihkan backup dengan subkategori");
  const ref2 = await get("/api/ref");
  const c2 = ref2.categories.find((c) => c.name === "Kopi Susu");
  const p2 = ref2.categories.find((c) => c.name === "Ngopi Induk");
  ok(c2 && p2 && c2.parent_id === p2.id, "setelah pulih: hubungan induk–anak utuh");
  // hapus induk → anak tetap ada
  await p.request.delete(BASE + `/api/categories/${p2.id}`, { headers: H });
  ok((await get("/api/ref")).categories.find((c) => c.name === "Kopi Susu")?.parent_id === null, "induk dihapus → anak jadi kategori utama");

  // riwayat penyesuaian saldo
  const acc2 = (await get("/api/ref")).accounts.find((a) => a.name === "BCA");
  ok((await get(`/api/accounts/${acc2.id}/adjustments`)).adjustments.length === 0, "belum ada riwayat penyesuaian");
  ok((await patch(`/api/accounts/${acc2.id}`, { initial_balance: 650000 })).ok(), "saldo awal dikoreksi (penyesuaian)");
  const adj = (await get(`/api/accounts/${acc2.id}/adjustments`)).adjustments;
  ok(adj.length === 1 && adj[0].diff === 150000, "riwayat mencatat selisih +150.000");
  await p.goto(`${BASE}/rekening/${acc2.id}`);
  await p.waitForSelector('[data-testid="adjust-history"]');
  ok(true, "UI: riwayat penyesuaian tampil");
  const rep = await get(`/api/reports?start=${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z&end=${new Date(Date.now() + 86400000 * 40).toISOString()}`);
  ok(Number(rep.totals.income) === 0, "penyesuaian bukan pemasukan di laporan");
  await browser.close();
})();
