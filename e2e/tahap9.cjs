// E2E Tahap 9: notifikasi push. Server harus berjalan dengan
//   CRON_SECRET=ci-secret VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... PUSH_OUTBOX_FILE=$PUSH_OUTBOX_FILE
// (kunci VAPID sembarang pasangan yang valid, mis. dari `npm run vapid`). Pengiriman nyata ke FCM/Mozilla tidak diuji.
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const fs = require("node:fs");
const BASE = "http://localhost:3000";
const OUTBOX = process.env.PUSH_OUTBOX_FILE || "/tmp/sft-push.jsonl";
const SECRET = process.env.CRON_SECRET || "ci-secret";
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const email = `push${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const sent = () => (fs.existsSync(OUTBOX) ? fs.readFileSync(OUTBOX, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const iso = (d) => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

(async () => {
  fs.writeFileSync(OUTBOX, "");
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], permissions: ["notifications"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|50[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const H = { origin: BASE };
  const get = async (p) => (await page.request.get(BASE + p)).json();
  const post = async (p, data, method = "post") => { const r = await page.request[method](BASE + p, { data, headers: H }); return { ok: r.ok(), status: r.status(), body: await r.json().catch(() => ({})) }; };
  const cron = async (auth = `Bearer ${SECRET}`) => { const r = await page.request.get(BASE + "/api/cron/reminders", { headers: { authorization: auth } }); return { status: r.status(), body: await r.json().catch(() => ({})) }; };

  await page.goto(BASE + "/register");
  await page.fill("#name", "Pia"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  // 1. konfigurasi
  const info = await get("/api/push");
  ok(info.configured === true && !!info.publicKey && info.devices === 0, "push terkonfigurasi, belum ada perangkat");

  // 2. validasi & pendaftaran perangkat
  const bad = await post("/api/push", { endpoint: "bukan-url", keys: { p256dh: "x", auth: "y" } });
  ok(!bad.ok, "langganan tidak valid ditolak");
  const sub = { endpoint: "https://push.example.test/sub/" + Date.now(), keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } };
  ok((await post("/api/push", sub)).ok, "perangkat terdaftar");
  ok((await post("/api/push", sub)).ok && (await get("/api/push")).devices === 1, "daftar ulang endpoint sama tidak menggandakan");

  // 3. cron hanya dengan rahasia
  ok((await cron("Bearer salah")).status === 401, "cron tanpa rahasia ditolak");

  // 4. satu pengingat -> satu push (isi mengikuti bahasa)
  const acc = (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 5000000 })).body;
  await post("/api/bills", { name: "Listrik PLN", bill_type: "electricity", amount: 450000, next_due_date: iso(1), frequency: "monthly", account_id: acc.id, remind_days_before: 3 });
  const r1 = await get("/api/reminders");
  ok(r1.unread === 1, "pengingat tagihan dibuat");
  let c = await cron();
  ok(c.status === 200 && c.body.push && c.body.push.sent >= 1, "cron mengirim push: " + JSON.stringify(c.body.push));
  let out = sent().filter((s) => s.endpoint === sub.endpoint);
  ok(out.length === 1 && out[0].title === "Listrik PLN" && /Jatuh tempo 1 hari lagi/.test(out[0].body) && out[0].url === "/notifikasi", "isi push: " + (out[0] ? `${out[0].title} — ${out[0].body}` : "kosong"));

  // 5. tidak dikirim dua kali
  c = await cron();
  ok(sent().filter((s) => s.endpoint === sub.endpoint).length === 1, "pengingat yang sama tidak di-push ulang");

  // 6. pengingat sudah dibaca tidak di-push
  await post("/api/bills", { name: "Air PDAM", bill_type: "water", amount: 100000, next_due_date: iso(1), frequency: "monthly", account_id: acc.id, remind_days_before: 3 });
  const list = (await get("/api/reminders")).items.find((i) => i.title === "Air PDAM");
  ok(!!list, "pengingat kedua dibuat");
  ok((await post("/api/reminders/read", { id: list.id })).ok, "pengingat ditandai dibaca");
  await cron();
  ok(!sent().some((s) => s.title === "Air PDAM"), "pengingat yang sudah dibaca tidak di-push");

  // 7. banyak pengingat -> ringkasan satu notifikasi
  for (let i = 1; i <= 4; i++) await post("/api/bills", { name: `Tagihan ${i}`, bill_type: "other", amount: 10000 * i, next_due_date: iso(2), frequency: "monthly", account_id: acc.id, remind_days_before: 3 });
  await get("/api/reminders");
  fs.writeFileSync(OUTBOX, "");
  await cron();
  out = sent().filter((s) => s.endpoint === sub.endpoint);
  ok(out.length === 1 && out[0].title === "Pengingat baru" && /\b\d+ pengingat/.test(out[0].body), "lebih dari 3 pengingat diringkas: " + (out[0] ? out[0].body : "kosong"));

  // 8. notifikasi uji
  fs.writeFileSync(OUTBOX, "");
  const t = await post("/api/push/test", {});
  ok(t.ok && t.body.sent === 1 && sent().some((s) => s.tag === "test"), "notifikasi uji terkirim");

  // 9. bahasa Inggris untuk ringkasan & uji
  await post("/api/lang", { lang: "en" });
  fs.writeFileSync(OUTBOX, "");
  await post("/api/push/test", {});
  ok(sent().some((s) => s.title === "Test notification"), "notifikasi uji berbahasa Inggris");
  await post("/api/lang", { lang: "id" });

  // 10. kartu pengaturan
  await page.goto(BASE + "/pengaturan");
  await page.waitForSelector("text=Notifikasi push");
  await page.waitForTimeout(800);
  ok(await page.locator("text=Notifikasi push").first().isVisible(), "kartu Notifikasi push tampil di Pengaturan");
  await page.screenshot({ path: `${SHOTS}/t9-pengaturan-push.png`, fullPage: true });
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), "tanpa horizontal scroll");

  // 11. hapus perangkat
  ok((await post("/api/push", { endpoint: sub.endpoint }, "delete")).ok && (await get("/api/push")).devices === 0, "perangkat dihapus");
  fs.writeFileSync(OUTBOX, "");
  await cron();
  ok(sent().length === 0, "tanpa perangkat tidak ada push");

  ok(errors.length === 0, "tanpa error browser" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error("GAGAL: " + e.message); process.exit(1); });
