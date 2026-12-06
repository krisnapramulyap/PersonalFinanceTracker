// E2E Tahap 18: kunci aplikasi PIN (aktifkan, kunci saat dibuka ulang, PIN salah, jeda percobaan, buka, ubah, matikan, lupa PIN).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

async function unlock(p, pin) {
  await p.waitForSelector('[data-testid="app-lock"]');
  await p.fill('[data-testid="lock-input"]', pin); await p.keyboard.press("Enter");
  await p.waitForSelector('[data-testid="app-lock"]', { state: "detached" });
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(BASE + "/register");
  await p.fill("#name", "kunci"); await p.fill("#email", `kunci${stamp}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  // 1. tanpa PIN: tidak ada layar kunci
  ok((await p.locator('[data-testid="app-lock"]').count()) === 0, "awal: tanpa PIN tidak ada layar kunci");

  // 2. aktifkan PIN (validasi: tidak sama)
  await p.goto(BASE + "/pengaturan");
  await p.waitForSelector('[data-testid="lock-enable"]');
  await p.click('[data-testid="lock-enable"]');
  await p.fill('[data-testid="lock-new"]', "2468"); await p.fill('[data-testid="lock-confirm"]', "2469");
  await p.click('[data-testid="lock-save"]');
  await p.waitForSelector("text=tidak sama");
  ok((await p.locator('[data-testid="lock-enable"]').count()) === 0 && (await p.locator('[data-testid="lock-new"]').count()) === 1, "PIN tidak sama ditolak, formulir tetap terbuka");
  await p.fill('[data-testid="lock-confirm"]', "2468");
  await p.click('[data-testid="lock-save"]');
  await p.waitForSelector('[data-testid="lock-now"]');
  ok(true, "PIN 2468 tersimpan; tombol Kunci sekarang muncul");
  const stored = await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("sft-pin:")).map(([, v]) => v).join());
  ok(stored.length > 0 && !stored.includes("2468"), "PIN tersimpan sebagai hash (bukan teks polos)");

  // 3. kunci sekarang
  await p.click('[data-testid="lock-now"]');
  await p.waitForSelector('[data-testid="app-lock"]');
  ok(await p.locator("#app-shell").evaluate((el) => getComputedStyle(el).visibility === "hidden"), "layar kunci tampil dan isi aplikasi tersembunyi");

  // 4. PIN salah
  await p.fill('[data-testid="lock-input"]', "1111"); await p.keyboard.press("Enter");
  await p.waitForSelector("text=PIN salah");
  ok(true, "PIN salah ditolak");

  // 5. PIN benar
  await p.fill('[data-testid="lock-input"]', "2468"); await p.keyboard.press("Enter");
  await p.waitForSelector('[data-testid="app-lock"]', { state: "detached" });
  ok(await p.locator("#app-shell").evaluate((el) => getComputedStyle(el).visibility === "visible"), "PIN benar membuka kunci");

  // 6. muat ulang: langsung terkunci tanpa kilatan isi
  await p.reload();
  await p.waitForSelector('[data-testid="app-lock"]');
  ok(await p.locator("#app-shell").evaluate((el) => getComputedStyle(el).visibility === "hidden"), "muat ulang: terkunci lagi");

  // 7. jeda setelah 5 kali salah
  for (let i = 0; i < 5; i++) {
    await p.fill('[data-testid="lock-input"]', "0000"); await p.keyboard.press("Enter");
    await p.waitForTimeout(400);
  }
  await p.waitForSelector("text=Terlalu banyak percobaan");
  ok(await p.locator('[data-testid="lock-input"]').isDisabled(), "setelah 5x salah: input dikunci sementara");
  // hapus jeda untuk lanjut tes (jeda disimpan di localStorage)
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("sft-pin-fail:")) localStorage.removeItem(k); });
  await p.reload();
  await p.waitForSelector('[data-testid="lock-input"]:not([disabled])');
  await p.fill('[data-testid="lock-input"]', "2468"); await p.keyboard.press("Enter");
  await p.waitForSelector('[data-testid="app-lock"]', { state: "detached" });

  // 8. ubah PIN lalu matikan
  await p.goto(BASE + "/pengaturan");
  await unlock(p, "2468");
  await p.waitForSelector('[data-testid="lock-now"]');
  await p.click('text=Ubah PIN');
  await p.fill('[data-testid="lock-cur"]', "2468"); await p.fill('[data-testid="lock-new"]', "135790"); await p.fill('[data-testid="lock-confirm"]', "135790");
  await p.click('[data-testid="lock-save"]');
  await p.waitForSelector('[data-testid="lock-now"]');
  await p.reload();
  await p.waitForSelector('[data-testid="app-lock"]');
  await p.fill('[data-testid="lock-input"]', "2468"); await p.keyboard.press("Enter");
  await p.waitForSelector("text=PIN salah");
  await p.fill('[data-testid="lock-input"]', "135790"); await p.keyboard.press("Enter");
  await p.waitForSelector('[data-testid="app-lock"]', { state: "detached" });
  ok(true, "PIN diubah menjadi 6 angka; PIN lama tidak berlaku");
  await p.goto(BASE + "/pengaturan");
  await unlock(p, "135790");
  await p.waitForSelector('[data-testid="lock-disable"]');
  await p.click('[data-testid="lock-disable"]');
  await p.fill('[data-testid="lock-cur"]', "135790");
  await p.click('[data-testid="lock-save"]');
  await p.waitForSelector('[data-testid="lock-enable"]');
  await p.reload();
  await p.waitForSelector("h1");
  ok((await p.locator('[data-testid="app-lock"]').count()) === 0, "PIN dimatikan: tidak terkunci lagi setelah muat ulang");

  // 9. lupa PIN: keluar akun dan PIN dihapus
  await p.click('[data-testid="lock-enable"]');
  await p.fill('[data-testid="lock-new"]', "5555"); await p.fill('[data-testid="lock-confirm"]', "5555");
  await p.click('[data-testid="lock-save"]');
  await p.waitForSelector('[data-testid="lock-now"]');
  await p.reload();
  await p.waitForSelector('[data-testid="app-lock"]');
  await p.click("text=Lupa PIN");
  await p.waitForURL("**/login");
  ok(await p.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith("sft-pin:"))), "Lupa PIN: keluar akun, PIN perangkat dihapus");

  ok(errors.length === 0, "tanpa error browser " + (errors.length ? "Error browser: [" + errors.join("|") + "]" : ""));
  await browser.close();
})().catch((e) => { console.log("GAGAL " + e.message); process.exit(1); });
