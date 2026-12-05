const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const email = `uji6${Date.now()}@test.local`;
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const iso = (add) => new Date(Date.now() + add * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/404|400|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const get = async (p) => (await page.request.get(BASE + p)).json();
  const post = async (p, data, method = "post") => { const r = await page.request[method](BASE + p, { data }); if (!r.ok()) throw new Error(p + " " + (await r.text())); return r.json(); };
  const noOverflow = async (name) => ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `tanpa horizontal scroll: ${name}`);

  await page.goto(BASE + "/register");
  await page.fill("#name", "Rina"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  // belum ada apa pun -> tidak ada pengingat
  let r = await get("/api/reminders");
  ok(r.unread === 0 && r.items.length === 0, "akun baru: tanpa pengingat");

  const acc = await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 });
  await post("/api/bills", { name: "Listrik PLN", bill_type: "electricity", amount: 450000, next_due_date: iso(2), frequency: "monthly", account_id: acc.id, remind_days_before: 3 });
  await post("/api/bills", { name: "Internet", bill_type: "internet", amount: 300000, next_due_date: iso(25), frequency: "monthly", account_id: acc.id, remind_days_before: 3 });

  // lonceng menampilkan jumlah belum dibaca
  await page.goto(BASE + "/dashboard");
  await page.waitForSelector("a[aria-label^='Notifikasi,']");
  const badge = (await page.locator("a[aria-label^='Notifikasi,']").innerText()).trim();
  ok(badge === "1", `lonceng menampilkan 1 pengingat (dapat: ${badge})`);

  // halaman notifikasi
  await page.click("a[aria-label^='Notifikasi,']");
  await page.waitForSelector("text=Listrik PLN");
  const txt = await page.locator("main").innerText();
  ok(/Jatuh tempo 2 hari lagi/.test(txt) && /450\.000/.test(txt), "pesan berisi sisa hari dan nominal rupiah");
  ok(!/Internet/.test(txt), "tagihan yang masih jauh tidak diingatkan");
  await noOverflow("notifikasi HP");
  await page.screenshot({ path: `${SHOTS}/t6-notifikasi-hp.png` });

  // tandai dibaca -> badge hilang
  await page.click("text=Tandai dibaca");
  await page.waitForFunction(() => !document.querySelector("a[aria-label^='Notifikasi,']"));
  ok(true, "lencana hilang setelah ditandai dibaca");
  r = await get("/api/reminders");
  ok(r.unread === 0 && r.items.length === 1, "status dibaca tersimpan di server & tidak menggandakan");

  // pengingat baru dari anggaran (>80%) setelah transaksi
  const cat = (await get("/api/ref")).categories.find((c) => c.kind === "expense");
  const month = new Date().toISOString().slice(0, 7);
  await post("/api/budgets", { category_id: cat.id, month, amount: 1000000 });
  await post("/api/entries", { kind: "expense", amount: 900000, account_id: acc.id, category_id: cat.id, description: "Belanja besar", occurred_at: new Date().toISOString(), client_ref: require("node:crypto").randomUUID() });
  r = await get("/api/reminders");
  ok(r.items.some((x) => x.type === "budget" && /90%/.test(x.message)), "anggaran 90% memicu pengingat");
  ok(r.unread === 1, "hanya pengingat baru yang belum dibaca");

  // preferensi: matikan anggaran, buat tagihan baru; matikan tagihan
  await page.goto(BASE + "/pengaturan");
  await page.waitForSelector("#pref-bills:not([disabled])");
  await page.uncheck("#pref-bills");
  await page.waitForTimeout(600);
  const prefs = (await get("/api/preferences")).notification_prefs;
  ok(prefs.bills === false && prefs.budgets === true, "preferensi tersimpan (tagihan mati, anggaran tetap)");
  await post("/api/bills", { name: "PDAM", bill_type: "water", amount: 100000, next_due_date: iso(1), frequency: "monthly", account_id: acc.id, remind_days_before: 3 });
  r = await get("/api/reminders");
  ok(!r.items.some((x) => x.title === "PDAM"), "tagihan baru tidak diingatkan saat preferensi tagihan mati");
  await noOverflow("pengaturan HP");

  // cron: tanpa rahasia ditolak
  const c = await page.request.get(BASE + "/api/cron/reminders");
  ok(c.status() === 401, "cron pengingat menolak tanpa CRON_SECRET");
  const c2 = await page.request.get(BASE + "/api/cron/reminders", { headers: { authorization: "Bearer salah" } });
  ok(c2.status() === 401, "cron pengingat menolak rahasia salah");

  // desktop
  const d = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await d.newPage();
  await dp.goto(BASE + "/login");
  await dp.fill("#email", email); await dp.fill("#password", "rahasia123");
  await dp.click("button[type=submit]");
  await dp.waitForURL("**/dashboard");
  await dp.goto(BASE + "/notifikasi"); await dp.waitForSelector("text=Anggaran");
  await dp.screenshot({ path: `${SHOTS}/t6-notifikasi-desktop.png` });
  ok(!(await dp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), "tanpa horizontal scroll: notifikasi desktop");

  console.log("Error browser:", errors.length ? errors : "tidak ada");
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error("GAGAL: " + e.message); process.exit(1); });
