// E2E Tahap 19: workspace (ruang keuangan): buat ruang Bisnis, pindah tanpa logout, data terpisah, ruang tidak bisa dipakai orang lain / login.
const { chromium } = require("playwright");
const crypto = require("crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function register(name) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(name + ": " + e.message));
    await page.goto(BASE + "/register");
    await page.fill("#name", name); await page.fill("#email", `${name}${stamp}@example.com`); await page.fill("#password", "rahasia123");
    await page.click("button[type=submit]");
    await page.waitForURL("**/dashboard");
    await page.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
    await page.keyboard.press("Escape");
    await page.waitForSelector('[data-testid="tour"]', { state: "detached" });
    return page;
  }
  async function addEntry(p, desc, amount) {
    const ref = await (await p.request.get(BASE + "/api/ref")).json();
    const cat = ref.categories.find((c) => c.kind === "income");
    const r = await p.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), account_id: ref.accounts[0].id, category_id: cat.id, kind: "income", amount, description: desc, occurred_at: new Date().toISOString() }, headers: H });
    return { ok: r.ok(), accountId: ref.accounts[0].id };
  }
  const txText = async (p) => { await p.goto(BASE + "/transaksi"); await p.waitForSelector("h1"); await p.waitForTimeout(1500); return p.locator("main").innerText(); };

  const a = await register("ruang");
  const personal = await addEntry(a, "gaji pribadi", 100000);
  ok(personal.ok, "ruang Pribadi: transaksi 'gaji pribadi' dibuat");
  ok((await a.locator('[data-testid="ws-active-name"]').innerText()) === "Pribadi", "awal: ruang aktif = Pribadi");

  // buat ruang Bisnis dan pindah (halaman dimuat ulang, tanpa logout)
  await a.click('[data-testid="ws-switcher"]');
  // mengetik per karakter: fokus tidak boleh loncat (regresi: input hanya menerima 1 karakter)
  await a.click('[data-testid="ws-name"]');
  await a.keyboard.type("Warung Kopi", { delay: 30 });
  ok((await a.inputValue('[data-testid="ws-name"]')) === "Warung Kopi", "nama ruang bisa diketik utuh karakter demi karakter");
  await a.click('[data-testid="ws-kind-business"]');
  await Promise.all([a.waitForNavigation({ url: "**/dashboard" }), a.click('[data-testid="ws-create"]')]);
  await a.waitForSelector('[data-testid="ws-active-name"]');
  ok((await a.locator('[data-testid="ws-active-name"]').innerText()) === "Warung Kopi", "setelah buat: ruang aktif = Warung Kopi");
  const biz = await addEntry(a, "omzet warung", 50000);
  ok(biz.ok && biz.accountId !== personal.accountId, "ruang Bisnis punya rekening sendiri; transaksi 'omzet warung' dibuat");

  let body = await txText(a);
  ok(/omzet warung/.test(body) && !/gaji pribadi/.test(body), "Bisnis: hanya melihat transaksinya sendiri");
  // tetap di ruang Bisnis setelah muat ulang (pilihan tersimpan di sesi)
  await a.reload(); await a.waitForSelector('[data-testid="ws-active-name"]');
  ok((await a.locator('[data-testid="ws-active-name"]').innerText()) === "Warung Kopi", "muat ulang: tetap di Warung Kopi");

  // kembali ke Pribadi
  await a.click('[data-testid="ws-switcher"]');
  await a.waitForSelector('[data-testid="ws-item-personal"]');
  await Promise.all([a.waitForNavigation({ url: "**/dashboard" }), a.click('[data-testid="ws-item-personal"]')]);
  await a.waitForSelector('[data-testid="ws-active-name"]');
  ok((await a.locator('[data-testid="ws-active-name"]').innerText()) === "Pribadi", "kembali ke Pribadi tanpa login ulang");
  body = await txText(a);
  ok(/gaji pribadi/.test(body) && !/omzet warung/.test(body), "Pribadi: tidak melihat transaksi Bisnis");

  // daftar ruang
  const state = await (await a.request.get(BASE + "/api/workspaces")).json();
  const bizWs = state.list.find((w) => w.kind === "business");
  ok(state.list.length === 2 && state.active.kind === "personal" && !!bizWs, "API: 2 ruang (Pribadi + Bisnis), aktif Pribadi");

  // orang lain tidak bisa memakai ruang ini
  const b = await register("orang");
  const sw = await b.request.post(BASE + "/api/workspaces/switch", { data: { id: bizWs.id }, headers: H });
  ok(sw.status() === 404, "pengguna lain tidak bisa pindah ke ruang Bisnis milik orang (404)");
  const bs = await (await b.request.get(BASE + "/api/workspaces")).json();
  ok(bs.list.length === 1 && bs.list[0].kind === "personal", "pengguna lain hanya melihat ruang Pribadinya");
  const bt = await b.request.get(BASE + "/api/transactions");
  ok(!/omzet warung|gaji pribadi/.test(await bt.text()), "data milik A tidak bocor ke B");

  // ruang tidak bisa dipakai login
  const login = await a.request.post(BASE + "/api/auth/login", { data: { email: `ws-${bizWs.id}@workspace.invalid`, password: "workspace" }, headers: H });
  ok(login.status() === 401 || login.status() === 400, "baris ruang tidak bisa dipakai login (" + login.status() + ")");

  // batas jumlah & validasi
  const bad = await a.request.post(BASE + "/api/workspaces", { data: { name: "  ", kind: "business" }, headers: H });
  ok(bad.status() === 400, "nama ruang kosong ditolak");
  const bad2 = await a.request.post(BASE + "/api/workspaces", { data: { name: "X", kind: "personal" }, headers: H });
  ok(bad2.status() === 400, "jenis 'personal' tidak bisa dibuat manual");

  ok(errors.length === 0, "tanpa error browser " + (errors.length ? "Error browser: [" + errors.join("|") + "]" : ""));
  await browser.close();
})().catch((e) => { console.log("GAGAL " + e.message); process.exit(1); });
