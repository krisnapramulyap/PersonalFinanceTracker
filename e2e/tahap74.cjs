// E2E Tahap 74: undangan ruang kedaluwarsa (14 hari), undang ulang, label peran Editor/Viewer.
// Butuh psql + DATABASE_URL di lingkungan (dipakai untuk "menuakan" undangan).
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const DB = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/sft";
const sql = (q) => execFileSync("psql", [DB, "-qAtc", q], { encoding: "utf8" });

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
  const get = async (p, url) => (await p.request.get(BASE + url)).json();

  const a = await register("pemilikx"), b = await register("tamux");
  const ws = (await (await post(a, "/api/workspaces", { name: "Ruang Uji", kind: "shared" })).json()).created.id;
  const email = `tamux${stamp}@example.com`;
  const view = Object.fromEntries(["transactions", "accounts", "budgets", "bills", "debts", "savings", "categories"].map((k) => [k, "view"]));
  ok((await post(a, `/api/workspaces/${ws}/members`, { email, permissions: view })).status() === 201, "undangan (Viewer) terkirim");
  ok((await get(b, "/api/workspaces")).invitations.length === 1, "undangan baru terlihat oleh yang diundang");

  sql(`update workspace_members set created_at = now() - interval '15 days' where workspace_id = '${ws}' and role = 'member'`);
  ok((await get(b, "/api/workspaces")).invitations.length === 0, "undangan >14 hari tidak tampil lagi");
  ok((await post(b, `/api/workspaces/${ws}/respond`, { action: "accept" })).status() === 404, "menyetujui undangan kedaluwarsa ditolak");
  const m1 = (await get(a, `/api/workspaces/${ws}/members`)).members.find((m) => m.role === "member");
  ok(m1 && m1.expired === true, "pemilik melihat undangan bertanda kedaluwarsa");

  await a.goto(BASE + `/pengaturan/ruang`);
  await a.waitForSelector('[data-testid="ws-reinvite"]', { timeout: 15000 });
  await a.click('[data-testid="ws-reinvite"]');
  await a.waitForSelector('[data-testid="ws-reinvite"]', { state: "detached", timeout: 15000 });
  ok((await get(b, "/api/workspaces")).invitations.length === 1, "undang ulang → undangan aktif lagi");
  ok((await post(b, `/api/workspaces/${ws}/respond`, { action: "accept" })).ok(), "undangan baru bisa disetujui");
  const m2 = (await get(a, `/api/workspaces/${ws}/members`)).members.find((m) => m.role === "member");
  ok(m2 && m2.status === "active" && m2.expired === false && Object.values(m2.permissions).every((v) => v === "view"), "anggota aktif dengan izin Viewer terjaga");
  await a.goto(BASE + `/pengaturan/ruang`);
  await a.waitForSelector('[data-testid="ws-members"]', { timeout: 15000 });
  ok(/Viewer/.test(await a.locator('[data-testid="ws-members"]').innerText()), "UI menampilkan peran Viewer");
  await browser.close();
})();
