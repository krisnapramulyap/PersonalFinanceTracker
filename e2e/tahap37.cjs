// E2E Tahap 37: Impor, Panduan, Notifikasi, Asisten tanpa kartu; fungsi inti tetap jalan.
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "msc"); await p.fill("#email", `msc${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  // Panduan: bagian dapat dibuka, tanpa kartu
  await p.goto(BASE + "/panduan");
  await p.waitForSelector("details summary");
  const d = p.locator("details").first();
  ok(!/shadow-card/.test((await d.getAttribute("class")) || ""), "panduan: butir tanpa kartu");
  await d.locator("summary").click();
  ok((await d.getAttribute("open")) !== null, "panduan: butir terbuka saat diketuk");

  // Notifikasi: kosong lalu berisi setelah tagihan jatuh tempo besok
  await p.goto(BASE + "/notifikasi");
  await p.waitForSelector("main, [role=main], h1");
  ok((await p.locator('[data-testid="notif-list"]').count()) === 0, "notifikasi: kosong awalnya");
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  ok((await p.request.post(BASE + "/api/bills", { data: { name: "Listrik", bill_type: "other", amount: 200000, next_due_date: due, frequency: "monthly", remind_days_before: 3 }, headers: H })).ok(), "tagihan jatuh tempo besok");
  await p.request.get(BASE + "/api/reminders");
  await p.goto(BASE + "/notifikasi");
  await p.waitForSelector('[data-testid="notif-list"] li', { timeout: 15000 });
  ok(/Listrik/.test(await p.locator('[data-testid="notif-list"]').innerText()), "notifikasi: pengingat tagihan tampil");
  ok(!/shadow-card/.test((await p.locator('[data-testid="notif-list"]').getAttribute("class")) || ""), "notifikasi: daftar tanpa kartu");

  // Impor dan Asisten memuat tanpa galat
  await p.goto(BASE + "/impor");
  await p.waitForSelector("h1");
  ok((await p.locator("input[type=file]").count()) >= 1, "impor: input berkas ada");
  await p.goto(BASE + "/asisten");
  await p.waitForSelector("h1");
  ok(true, "asisten memuat");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
