// E2E Tahap 15: tur pengenalan akun baru, menu Panduan, daftar langkah awal, dan pemeriksaan aksesibilitas (axe-core).
const { chromium, devices } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function register(name, device) {
    const ctx = await browser.newContext(device ? { ...devices[device] } : { viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(name + ": " + e.message));
    await page.goto(BASE + "/register");
    await page.fill("#name", name); await page.fill("#email", `${name}${stamp}@example.com`); await page.fill("#password", "rahasia123");
    await page.click("button[type=submit]");
    await page.waitForURL("**/dashboard");
    return page;
  }

  // 1. akun baru: tur muncul otomatis, 12 langkah
  const p = await register("tur", "Pixel 7");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  ok(true, "akun baru: tur pengenalan muncul otomatis");
  ok((await p.locator('[role="dialog"]').getAttribute("aria-label")) === "Langkah 1 dari 12", "judul dialog: Langkah 1 dari 12");
  for (let i = 0; i < 11; i++) await p.click('button:has-text("Lanjut")');
  ok(await p.locator('[role="dialog"]').getAttribute("aria-label") === "Langkah 12 dari 12", "melewati 12 langkah dengan tombol Lanjut");
  await p.click('button:has-text("Mulai memakai")');
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  await p.reload();
  await p.waitForSelector('[data-testid="checklist"]', { timeout: 15000 });
  ok((await p.locator('[data-testid="tour"]').count()) === 0, "setelah selesai, tur tidak muncul lagi saat dibuka ulang");

  // 2. daftar langkah awal: progres nyata
  ok(/0 dari 4/.test(await p.locator('[data-testid="checklist"]').innerText()), "langkah awal: 0 dari 4 di awal");
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const cat = ref.categories.find((c) => c.kind === "expense");
  await p.request.post(BASE + "/api/entries", { data: { client_ref: require("crypto").randomUUID(), account_id: ref.accounts[0].id, category_id: cat.id, kind: "expense", amount: 10000, description: "tes", occurred_at: new Date().toISOString() }, headers: H });
  await p.reload();
  await p.waitForSelector('[data-testid="checklist"]');
  ok(/(1|2) dari 4/.test(await p.locator('[data-testid="checklist"]').innerText()), "setelah mencatat transaksi, progres naik");
  await p.click('[data-testid="checklist"] button[aria-label="Sembunyikan"]');
  await p.waitForSelector('[data-testid="checklist"]', { state: "detached" });
  await p.reload(); await p.waitForSelector("h1");
  ok((await p.locator('[data-testid="checklist"]').count()) === 0, "daftar langkah awal bisa disembunyikan dan tetap tersembunyi");

  // 3. menu Panduan + ulangi tur
  await p.goto(BASE + "/panduan");
  await p.waitForSelector('[data-testid="replay-tour"]');
  ok((await p.locator("details").count()) >= 8, "menu Panduan: topik + FAQ tampil");
  await p.locator("details summary").first().click();
  ok(await p.locator("details[open]").count() === 1, "topik dapat dibuka");
  await p.click('[data-testid="replay-tour"]');
  await p.waitForSelector('[data-testid="tour"]');
  ok(true, "Ulangi tur memunculkan tur lagi");
  // 4. keyboard: Escape menutup dan fokus kembali
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  ok(true, "Escape menutup tur");

  // 5. tombol "Lewati" langsung menandai selesai
  const q = await register("lewat", "Pixel 7");
  await q.waitForSelector('[data-testid="tour"]');
  await q.click('button:has-text("Lewati")');
  await q.reload(); await q.waitForSelector("h1");
  ok((await q.locator('[data-testid="tour"]').count()) === 0, "Lewati: tur tidak muncul lagi");

  // 6. aksesibilitas: axe-core (WCAG A/AA) di halaman utama, mode terang dan gelap
  const d = await register("axe");
  await d.waitForSelector('[data-testid="tour"]');
  async function axe(page, label) {
    await page.addScriptTag({ path: require.resolve("axe-core") });
    const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } })).violations
      .filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => v.id + " x" + v.nodes.length + " " + (v.nodes[0]?.target || []).join(" ").slice(0, 80)));
    ok(res.length === 0, `aksesibilitas ${label}: tanpa pelanggaran serius/kritis ${res.join(" | ")}`);
  }
  await d.waitForTimeout(1500); // biarkan toast/animasi selesai sebelum mengukur kontras
  await axe(d, "tur (dialog)");
  await d.keyboard.press("Escape");
  for (const [path, label] of [["/dashboard", "dashboard"], ["/transaksi", "transaksi"], ["/panduan", "panduan"], ["/pengaturan", "pengaturan"], ["/rekening", "rekening"], ["/laporan", "laporan"], ["/anggaran", "anggaran"]]) {
    await d.goto(BASE + path); await d.waitForSelector("h1"); await d.waitForTimeout(600);
    await axe(d, label);
  }
  await d.emulateMedia({ colorScheme: "dark" });
  await d.goto(BASE + "/dashboard"); await d.waitForTimeout(800);
  await axe(d, "dashboard (sistem gelap)");

  // 7. skip link
  await d.goto(BASE + "/dashboard"); await d.waitForSelector("h1");
  await d.keyboard.press("Tab");
  ok(await d.evaluate(() => document.activeElement?.getAttribute("href") === "#konten"), "Tab pertama = tautan 'Lompat ke konten utama'");

  ok(errors.length === 0, "tanpa error browser " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
