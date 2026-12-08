// E2E Tahap 64: mode pelacakan (Simple/Standard/Advanced), modul manual, widget dasbor, cadangan; data tidak pernah berubah.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "trk"); await p.fill("#email", `tk${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();
  const navLinks = async () => p.locator('nav[aria-label] a').evaluateAll((els) => els.map((e) => e.getAttribute("href")));

  // data uji
  const acc = await (await send("POST", "/api/accounts", { name: "BCA", type: "bank", initial_balance: 500000 })).json();
  const cat = (await get("/api/ref")).categories.find((c) => c.kind === "expense");
  await send("POST", "/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 25000, account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual" });
  const snapshot = async () => JSON.stringify({ nw: await get("/api/net-worth"), tx: (await get("/api/transactions?limit=50")).total });
  const before = await snapshot();

  const def = await get("/api/preferences/tracking");
  ok(def.tracking_mode === "advanced" && def.widgets.length === 6 && def.widgets.every((w) => w.visible), "default: advanced, semua widget tampil");
  await p.goto(BASE + "/dashboard");
  ok((await navLinks()).includes("/investasi") && (await navLinks()).includes("/kartu-kredit"), "advanced: semua menu tampil");

  // Simple
  ok((await send("PATCH", "/api/preferences/tracking", { tracking_mode: "simple" })).ok(), "ganti ke Simple");
  await p.goto(BASE + "/dashboard");
  await p.waitForSelector('[data-testid="dash-widgets"]');
  const simple = await navLinks();
  ok(!simple.includes("/investasi") && !simple.includes("/kartu-kredit") && !simple.includes("/anggaran") && simple.includes("/transaksi") && simple.includes("/rekening") && simple.includes("/pengaturan"), "Simple: modul lanjutan disembunyikan, menu inti tetap");
  ok(await p.locator('[data-widget="position"]').count() === 0 && await p.locator('[data-widget="networth"]').count() === 1, "Simple: widget posisi disembunyikan, kekayaan bersih tetap");
  ok((await p.request.get(BASE + "/investasi")).status() === 200, "halaman modul tersembunyi tetap bisa dibuka lewat alamat");
  ok(await snapshot() === before, "data tidak berubah setelah ganti ke Simple");

  // modul manual menimpa mode
  ok((await send("PATCH", "/api/preferences/tracking", { enabled_modules: { investments: true } })).ok(), "aktifkan modul Investasi manual");
  await p.goto(BASE + "/dashboard");
  ok((await navLinks()).includes("/investasi") && !(await navLinks()).includes("/kartu-kredit"), "modul manual tampil, lainnya tetap tersembunyi");

  // Standard
  await send("PATCH", "/api/preferences/tracking", { tracking_mode: "standard", enabled_modules: {} });
  await p.goto(BASE + "/dashboard");
  const std = await navLinks();
  ok(std.includes("/anggaran") && std.includes("/laporan") && !std.includes("/kartu-kredit"), "Standard: anggaran & laporan tampil, kartu kredit tidak");

  // widget: urutan + sembunyikan (API)
  const w = (await get("/api/preferences/tracking")).widgets;
  const reordered = [w.find((x) => x.id === "recent"), ...w.filter((x) => x.id !== "recent")].map((x) => x.id === "networth" ? { ...x, visible: false } : x);
  ok((await send("PATCH", "/api/preferences/tracking", { dashboard_widgets: reordered })).ok(), "simpan tata letak dasbor kustom");
  ok((await send("PATCH", "/api/preferences/tracking", { dashboard_widgets: [{ id: "recent", visible: true }, { id: "recent", visible: true }] })).status() === 400, "widget ganda ditolak");
  ok((await send("PATCH", "/api/preferences/tracking", { tracking_mode: "pro" })).status() === 400, "mode tidak dikenal ditolak");
  await p.goto(BASE + "/dashboard");
  await p.waitForSelector('[data-testid="dash-widgets"]');
  const order = await p.locator('[data-testid="dash-widgets"] > [data-widget]').evaluateAll((els) => els.map((e) => e.getAttribute("data-widget")));
  ok(order[0] === "recent" && !order.includes("networth"), `dasbor mengikuti urutan & visibilitas kustom (${order.join(",")})`);

  // UI pengaturan
  await p.goto(BASE + "/pengaturan/pelacakan");
  await p.waitForSelector('[data-testid="tracking-settings"]');
  await p.click('[data-testid="mode-advanced"]');
  await p.waitForFunction(() => document.querySelector('[data-testid="mode-advanced"]')?.getAttribute("aria-checked") === "true");
  ok((await get("/api/preferences/tracking")).tracking_mode === "advanced", "UI: pilih Advanced tersimpan");
  await p.click('[data-testid="mod-cards"]'); // matikan modul di atas bawaan advanced
  await p.waitForFunction(() => !document.querySelector('[data-testid="mod-cards"]')?.checked);
  const st = await get("/api/preferences/tracking");
  ok(st.enabled_modules.cards === false, "UI: modul manual dimatikan tersimpan sebagai pengecualian");
  await p.click('button:has-text("Kembalikan bawaan mode")');
  await p.waitForFunction(async () => (await (await fetch("/api/preferences/tracking")).json()).dashboard_widgets === null);
  const reset = await get("/api/preferences/tracking");
  ok(reset.dashboard_widgets === null && Object.keys(reset.enabled_modules).length === 0, "UI: kembalikan bawaan mode");

  // cadangan + pemulihan memuat preferensi
  await send("PATCH", "/api/preferences/tracking", { tracking_mode: "simple", enabled_modules: { reports: true } });
  const bk = await (await p.request.get(BASE + "/api/backup")).json();
  ok(bk.profile.tracking_mode === "simple" && bk.profile.enabled_modules.reports === true, "cadangan memuat preferensi tampilan");
  await send("PATCH", "/api/preferences/tracking", { tracking_mode: "advanced", enabled_modules: {} });
  const rs = await p.request.post(BASE + "/api/backup/restore?confirm=replace", { data: JSON.stringify(bk), headers: { ...H, "content-type": "application/json" } });
  const after = await get("/api/preferences/tracking");
  ok(rs.ok() && after.tracking_mode === "simple" && after.enabled_modules.reports === true, "pemulihan mengembalikan preferensi tampilan");
  ok(await snapshot() === before, "data keuangan sama setelah semua perubahan mode dan pemulihan");
  await browser.close();
})();
