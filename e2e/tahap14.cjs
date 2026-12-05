// E2E Tahap 14: akun gabungan (opsional) — undangan, PERSETUJUAN pasangan, berbagi satu data, putus kapan saja.
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function user(name) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(name + " pageerror: " + e.message));
    const email = `${name}${stamp}@example.com`;
    await page.goto(BASE + "/register");
    await page.fill("#name", name); await page.fill("#email", email); await page.fill("#password", "rahasia123");
    await page.click("button[type=submit]");
    await page.waitForURL("**/dashboard");
    return { page, email, api: page.request };
  }
  const names = async (u) => (await (await u.api.get(BASE + "/api/ref")).json()).accounts.map((a) => a.name);
  const addAcc = (u, name, bal) => u.api.post(BASE + "/api/accounts", { data: { name, type: "cash", initial_balance: bal }, headers: H });
  const hh = async (u) => (await u.api.get(BASE + "/api/household")).json();

  const A = await user("suami"), B = await user("istri"), C = await user("orang");
  await addAcc(A, "Tunai Bersama", 1_000_000);
  await addAcc(B, "Dompet Istri", 500_000);
  ok((await names(B)).includes("Dompet Istri") && !(await names(B)).includes("Tunai Bersama"), "sebelum gabung: istri hanya melihat datanya sendiri");

  // 1. undangan belum memberi akses
  let r = await A.api.post(BASE + "/api/household", { data: { email: "tidak-ada@example.com" }, headers: H });
  ok(r.status() === 404, "undang email yang tidak terdaftar → 404");
  r = await A.api.post(BASE + "/api/household", { data: { email: A.email }, headers: H });
  ok(r.status() === 404, "tidak bisa mengundang diri sendiri");
  r = await A.api.post(BASE + "/api/household", { data: { email: B.email }, headers: H });
  ok(r.ok() && (await r.json()).state === "invited", "suami mengundang istri → menunggu persetujuan");
  ok(!(await names(B)).includes("Tunai Bersama"), "SEBELUM disetujui: istri belum melihat data suami");
  ok((await hh(B)).incoming?.fromEmail === A.email, "istri melihat undangan masuk");
  r = await C.api.post(BASE + "/api/household", { data: { email: B.email }, headers: H });
  ok(r.status() === 409, "akun lain tidak bisa mengundang istri (sudah punya undangan)");
  r = await B.api.patch(BASE + "/api/household", { data: { action: "accept" }, headers: { origin: "https://evil.example" } });
  ok(r.status() >= 400, "persetujuan lintas-origin ditolak");
  r = await A.api.patch(BASE + "/api/household", { data: { action: "accept" }, headers: H });
  ok(r.status() === 404, "suami tidak bisa menyetujui undangannya sendiri");

  // 2. persetujuan lewat UI
  await B.page.goto(BASE + "/dashboard");
  await B.page.waitForSelector('[data-testid="hh-banner"]');
  ok(true, "banner undangan tampil di aplikasi istri");
  await B.page.click('[data-testid="hh-banner"]');
  await B.page.waitForSelector('[data-testid="hh-incoming"]');
  await B.page.click('button:has-text("Setujui")');
  await B.page.waitForSelector('[data-testid="hh-active"]', { timeout: 15000 });
  ok(true, "istri menyetujui lewat UI → akun gabungan aktif");
  ok((await names(B)).includes("Tunai Bersama") && !(await names(B)).includes("Dompet Istri"), "setelah disetujui: istri memakai data suami");

  // 3. satu data yang sama, dua arah
  const cat = (await (await B.api.get(BASE + "/api/ref")).json()).categories.find((c) => c.kind === "expense");
  const acc = (await (await B.api.get(BASE + "/api/ref")).json()).accounts.find((a) => a.name === "Tunai Bersama");
  r = await B.api.post(BASE + "/api/entries", { data: { client_ref: require("crypto").randomUUID(), account_id: acc.id, category_id: cat.id, kind: "expense", amount: 40000, description: "belanja istri", occurred_at: new Date().toISOString() }, headers: H });
  ok(r.ok(), "istri mencatat pengeluaran");
  const bal = async (u) => (await (await u.api.get(BASE + "/api/ref")).json()).accounts.find((a) => a.name === "Tunai Bersama").balance;
  const balA = await bal(A);
  ok(balA === 960000, "suami langsung melihat saldo berubah (1.000.000 − 40.000) → " + balA);
  const balB = await bal(B);
  ok(balB === 960000, "saldo sama di kedua akun");
  ok((await hh(A)).state === "active" && (await hh(A)).role === "owner" && (await hh(B)).role === "member", "peran: suami pemilik, istri pasangan");
  r = await C.api.post(BASE + "/api/household", { data: { email: A.email }, headers: H });
  ok(r.status() === 409, "akun ketiga tidak bisa ikut bergabung");
  ok(!(await names(C)).includes("Tunai Bersama"), "akun ketiga tetap tidak melihat data suami");

  // 4. putus kapan saja (istri keluar) → kembali ke data sendiri, data bersama utuh
  await B.page.goto(BASE + "/pengaturan/gabung");
  B.page.on("dialog", (d) => d.accept());
  await B.page.click('button:has-text("Keluar dari akun gabungan")');
  await B.page.waitForSelector('text=Akun gabungan diputus.');
  ok((await names(B)).includes("Dompet Istri") && !(await names(B)).includes("Tunai Bersama"), "setelah keluar: istri kembali ke datanya sendiri");
  ok((await names(A)).includes("Tunai Bersama") && (await (await A.api.get(BASE + "/api/ref")).json()).accounts.find((a) => a.name === "Tunai Bersama").balance === 960000, "data suami utuh, catatan istri tetap ada");
  r = await B.api.get(BASE + "/api/transactions?limit=5");
  ok(!JSON.stringify(await r.json()).includes("belanja istri"), "istri tak lagi melihat transaksi suami");

  // 5. batalkan undangan, tolak undangan, undang lagi
  await A.api.post(BASE + "/api/household", { data: { email: B.email }, headers: H });
  r = await A.api.delete(BASE + "/api/household", { headers: H });
  ok(r.ok() && (await r.json()).state === "none", "pemilik membatalkan undangan");
  await A.api.post(BASE + "/api/household", { data: { email: B.email }, headers: H });
  r = await B.api.patch(BASE + "/api/household", { data: { action: "decline" }, headers: H });
  ok(r.ok() && (await hh(A)).state === "none" && (await names(B)).includes("Dompet Istri") && !(await names(B)).includes("Tunai Bersama"), "istri menolak undangan → tidak ada akses");
  await A.api.post(BASE + "/api/household", { data: { email: B.email }, headers: H });
  await B.api.patch(BASE + "/api/household", { data: { action: "accept" }, headers: H });
  r = await A.api.delete(BASE + "/api/household", { headers: H });
  ok(r.ok() && (await names(B)).includes("Dompet Istri") && !(await names(B)).includes("Tunai Bersama"), "pemilik memutuskan → istri langsung kehilangan akses");

  ok(errors.length === 0, "tanpa error browser " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
