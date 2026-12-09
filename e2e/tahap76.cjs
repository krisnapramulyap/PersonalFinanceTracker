// E2E Tahap 76: peran Admin ruang — pemilik mengangkat admin; admin mengundang/mengubah izin/mengeluarkan anggota biasa,
// tetapi tidak bisa mengganti nama/menghapus ruang, mengubah peran, atau mengeluarkan admin/pemilik.
const { chromium } = require("playwright");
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
  const req = (p, method, url, data) => p.request.fetch(BASE + url, { method, data, headers: H });
  const get = async (p, url) => (await p.request.get(BASE + url)).json();
  const mail = (n) => `${n}${stamp}@example.com`;

  const o = await register("pemilikz"), ad = await register("adminz"), m = await register("anggotaz"), x = await register("orangz");
  const ws = (await (await req(o, "POST", "/api/workspaces", { name: "Ruang Admin", kind: "shared" })).json()).created.id;
  const base = `/api/workspaces/${ws}/members`;
  for (const [n, p] of [["adminz", ad], ["anggotaz", m]]) {
    await req(o, "POST", base, { email: mail(n) });
    ok((await req(p, "POST", `/api/workspaces/${ws}/respond`, { action: "accept" })).ok(), `${n} menerima undangan`);
  }
  const idOf = async (n) => (await get(o, base)).members.find((r) => r.name === n || (r.email ?? "").startsWith(n)).memberId;
  const adminId = await idOf("adminz"), memberId = await idOf("anggotaz");

  ok((await req(ad, "POST", base, { email: mail("orangz") })).status() === 403, "anggota biasa belum bisa mengundang");
  ok((await req(ad, "PUT", base, { memberId, role: "admin" })).status() === 403, "anggota biasa tidak bisa mengubah peran");
  ok((await req(o, "PUT", base, { memberId: adminId, role: "admin" })).ok(), "pemilik mengangkat admin");
  ok((await get(o, base)).members.find((r) => r.memberId === adminId).role === "admin", "peran admin tersimpan");

  ok((await req(ad, "POST", base, { email: mail("orangz"), permissions: { transactions: "view" } })).status() === 201, "admin dapat mengundang");
  const adMembers = (await get(ad, base)).members;
  ok(adMembers.some((r) => r.status === "pending" && r.email), "admin melihat undangan menunggu + email");
  ok((await req(ad, "PATCH", base, { memberId, permissions: { transactions: "view" } })).ok(), "admin mengubah izin anggota biasa");
  const ownerId = adMembers.find((r) => r.role === "owner").memberId;
  ok((await req(ad, "PATCH", base, { memberId: ownerId, permissions: { transactions: "view" } })).status() === 404, "admin tidak bisa mengubah pemilik");
  ok((await req(ad, "PUT", base, { memberId, role: "admin" })).status() === 403, "admin tidak bisa mengangkat admin lain");
  ok((await req(ad, "PATCH", `/api/workspaces/${ws}`, { name: "Dibajak" })).status() === 403, "admin tidak bisa mengganti nama ruang");
  ok((await req(ad, "DELETE", `/api/workspaces/${ws}`, { confirm: "Ruang Admin" })).status() === 403, "admin tidak bisa menghapus ruang");
  ok((await req(ad, "DELETE", base, { memberId: ownerId })).status() === 404, "admin tidak bisa mengeluarkan pemilik");

  // admin mengeluarkan anggota biasa (undangan orangz yang menunggu)
  const pendingId = adMembers.find((r) => r.status === "pending").memberId;
  ok((await req(ad, "DELETE", base, { memberId: pendingId })).ok(), "admin membatalkan undangan anggota biasa");
  // UI: tombol Jadikan admin / Cabut admin
  await o.goto(BASE + "/pengaturan/ruang");
  await o.waitForSelector('[data-testid="ws-unadmin"]', { timeout: 15000 });
  ok(/Admin/.test(await o.locator('[data-testid="ws-members"]').innerText()), "UI pemilik menampilkan peran Admin");
  await o.click('[data-testid="ws-unadmin"]');
  await o.waitForSelector('[data-testid="ws-admin"]', { timeout: 15000 });
  ok((await get(o, base)).members.every((r) => r.role !== "admin"), "pemilik mencabut admin lewat UI");
  ok((await req(ad, "POST", base, { email: mail("orangz") })).status() === 403, "admin yang dicabut tidak bisa mengundang lagi");
  // admin dapat keluar sendiri
  await req(o, "PUT", base, { memberId: adminId, role: "admin" });
  ok((await req(ad, "DELETE", base, { memberId: adminId })).ok(), "admin dapat keluar sendiri");
  await browser.close();
})();
