// E2E Tahap 11: jadwal alokasi otomatis Pocket (cron /api/cron/recurring butuh CRON_SECRET).
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const SECRET = process.env.CRON_SECRET || "ci-secret";
const email = `sched${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const M = 1_000_000;
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|50[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const H = { origin: BASE };
  const get = async (p) => (await page.request.get(BASE + p)).json();
  const send = async (p, data, method = "post") => { const r = await page.request[method](BASE + p, { data, headers: H }); return { ok: r.ok(), status: r.status(), body: await r.json().catch(() => ({})) }; };
  const ref = () => get("/api/ref");
  const n = (v) => Number(v);
  const cron = async (auth = `Bearer ${SECRET}`) => { const r = await page.request.get(BASE + "/api/cron/recurring", { headers: { authorization: auth } }); return { status: r.status(), body: await r.json().catch(() => ({})) }; };

  await page.goto(BASE + "/register");
  await page.fill("#name", "Jadwal"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  const bca = (await send("/api/accounts", { name: "BCA", type: "bank", initial_balance: 1 * M })).body;
  const a = (await send("/api/pockets", { account_id: bca.id, name: "Darurat" })).body.id;
  const b = (await send("/api/pockets", { account_id: bca.id, name: "Liburan" })).body.id;
  const acc = async () => (await ref()).accounts.find((x) => x.id === bca.id);
  const pk = async (id) => n((await ref()).pockets.find((p) => p.id === id).balance);

  ok(!(await send("/api/pocket-schedules", { pocket_id: a, amount: 100, period: "daily", start_date: iso(0) })).ok, "periode tidak valid ditolak");
  ok(!(await send("/api/pocket-schedules", { pocket_id: a, amount: 100, period: "monthly", start_date: "bukan-tanggal" })).ok, "tanggal tidak valid ditolak");
  const s1 = await send("/api/pocket-schedules", { pocket_id: a, amount: 600_000, period: "monthly", start_date: iso(-1) });
  const s2 = await send("/api/pocket-schedules", { pocket_id: b, amount: 600_000, period: "monthly", start_date: iso(-1) });
  ok(s1.ok && s2.ok, "dua jadwal bulanan dibuat");

  // cron: hanya dengan rahasia
  ok((await cron("Bearer salah")).status === 401, "cron tanpa rahasia ditolak");
  let c = await cron();
  ok(c.status === 200 && c.body.allocated >= 1, "cron memindahkan alokasi: " + JSON.stringify(c.body));
  ok((await pk(a)) === 600_000 && (await pk(b)) === 0, "dana cukup untuk satu Pocket saja (prioritas urutan dibuat)");
  const acc1 = await acc();
  ok(n(acc1.balance) === 1 * M && n(acc1.unallocated) === 400_000, "saldo rekening tetap, belum dialokasikan 400rb");
  let list = (await get(`/api/pocket-schedules?account=${bca.id}`)).schedules;
  ok(list.find((x) => x.pocket_id === b).last_status === "waiting" && list.find((x) => x.pocket_id === a).last_status === "done", "status: Liburan menunggu dana, Darurat berhasil");
  ok(list.find((x) => x.pocket_id === a).next_run_date > iso(0).slice(0, 7), "jadwal berhasil maju ke bulan berikutnya");

  // cron lagi tanpa dana baru: tidak berubah
  c = await cron();
  ok((await pk(a)) === 600_000 && (await pk(b)) === 0, "cron ulang tanpa dana: tidak menggandakan");
  // ada dana baru
  const food = (await ref()).categories.find((x) => x.kind === "income").id;
  await send("/api/entries", { client_ref: crypto.randomUUID(), kind: "income", amount: 500_000, account_id: bca.id, category_id: food, occurred_at: new Date().toISOString(), source: "manual" });
  await cron();
  ok((await pk(b)) === 600_000, "dana masuk: jadwal yang menunggu berjalan di cron berikutnya");
  const hist = await get(`/api/allocations/history?account=${bca.id}&scope=manual`);
  ok(hist.rows.filter((x) => x.description === "auto:schedule").length === 2, "alokasi otomatis tercatat di riwayat");

  // jeda & hapus
  ok((await send(`/api/pocket-schedules/${s1.body.id}`, { is_active: false }, "patch")).ok, "jadwal dijeda");
  ok((await send(`/api/pocket-schedules/${s2.body.id}`, null, "delete")).ok && (await get(`/api/pocket-schedules?account=${bca.id}`)).schedules.length === 1, "jadwal dihapus");

  // backup/restore
  const snap = JSON.stringify(await get("/api/backup"));
  const rest = await page.request.post(BASE + "/api/backup/restore?confirm=replace", { data: snap, headers: { ...H, "content-type": "application/json" } });
  const sc = (await get("/api/pocket-schedules")).schedules;
  ok(rest.ok() && sc.length === 1 && sc[0].is_active === false, "pemulihan membawa jadwal (status jeda tetap)");

  // UI
  const bcaId = (await ref()).accounts.find((x) => x.name === "BCA").id;
  await page.goto(BASE + `/rekening/${bcaId}`);
  await page.waitForSelector("[data-testid=schedule-row]");
  ok((await page.locator("[data-testid=schedule-row]").count()) === 1, "UI: jadwal tampil di detail rekening");
  await page.click("[data-testid=add-schedule]");
  await page.selectOption("#sch-period", "weekly");
  await page.fill("#sch-amount", "50000");
  await page.click("[data-testid=sch-save]");
  await page.waitForSelector("[data-testid=schedule-row] >> nth=1");
  ok((await page.locator("[data-testid=schedule-row]").count()) === 2, "UI: tambah jadwal mingguan");
  await page.screenshot({ path: `${SHOTS}/tahap11-jadwal-mobile.png`, fullPage: true });
  await page.click("[data-testid=run-schedules]");
  await page.waitForSelector("[data-sonner-toast]");
  ok(true, "UI: tombol Jalankan sekarang");
  errors.length && console.log(errors.join("\n"));
  ok(errors.length === 0, "tanpa error browser");
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
