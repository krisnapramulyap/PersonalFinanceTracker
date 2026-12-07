// E2E Tahap 26: navigasi mobile: tab (Beranda, Transaksi, Tambah, Rekening, Lainnya), menu Lainnya berkelompok, tab aktif.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "navmobil"); await p.fill("#email", `nav${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  const nav = p.locator('nav[aria-label]').filter({ has: p.locator("a[href='/rekening']") }).last();
  const labels = (await nav.locator("a, button").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  ok(labels.join("|").includes("Transaksi") && labels.some((l) => /Rekening/.test(l)) && labels.some((l) => /Lainnya/.test(l)), "tab bawah: Transaksi, Rekening, Lainnya → " + labels.join(", "));
  ok(await nav.locator("a[href='/dashboard']").getAttribute("aria-current") === "page", "tab aktif bertanda aria-current");

  await nav.locator("button", { hasText: "Lainnya" }).click();
  await p.waitForSelector('[data-testid="more-menu"]');
  const more = p.locator('[data-testid="more-menu"]');
  const txt = await more.innerText();
  ok(/Keuangan/i.test(txt) && /Analisis/i.test(txt) && /Akun/i.test(txt), "menu Lainnya berkelompok");
  for (const l of ["Anggaran", "Utang & Piutang", "Laporan", "Pengaturan"]) ok(txt.includes(l), "menu memuat " + l);
  await p.waitForTimeout(600); // tunggu animasi sheet selesai
  if (SHOTS) await p.screenshot({ path: SHOTS + "/nav-more.png" });
  await more.locator("a[href='/anggaran']").click();
  await p.waitForURL("**/anggaran");
  ok(true, "membuka Anggaran dari menu Lainnya");
  await p.waitForFunction(() => !document.querySelector('[data-testid="more-menu"]'), null, { timeout: 5000 });
  ok(true, "menu tertutup setelah memilih");
  const nav2 = p.locator('nav[aria-label]').filter({ has: p.locator("a[href='/rekening']") }).last();
  await nav2.locator("a[href='/rekening']").click();
  await p.waitForURL("**/rekening");
  ok(await nav2.locator("a[href='/rekening']").getAttribute("aria-current") === "page", "tab Rekening aktif setelah dibuka");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/nav-rekening.png" });
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
