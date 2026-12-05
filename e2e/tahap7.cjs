// E2E Tahap 7: login Google (server Google tiruan) + lupa/reset kata sandi (outbox email berkas).
// Server aplikasi harus berjalan dengan: GOOGLE_CLIENT_ID=cid GOOGLE_CLIENT_SECRET=sec APP_URL=http://localhost:3000
//   GOOGLE_AUTH_URL=http://localhost:4010/auth GOOGLE_TOKEN_URL=http://localhost:4010/token MAIL_OUTBOX_FILE=$MAIL_OUTBOX_FILE
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const http = require("node:http");
const fs = require("node:fs");
const BASE = "http://localhost:3000";
const OUTBOX = process.env.MAIL_OUTBOX_FILE || "/tmp/sft-outbox.jsonl";
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

// ---- Google tiruan
let current = null; // klaim identitas yang akan "dipilih" pengguna
const codes = new Map();
const mock = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:4010");
  if (u.pathname === "/auth") {
    const code = "code" + Math.random().toString(36).slice(2);
    codes.set(code, { nonce: u.searchParams.get("nonce"), claims: current, challenge: u.searchParams.get("code_challenge") });
    const back = new URL(u.searchParams.get("redirect_uri"));
    back.searchParams.set("code", code); back.searchParams.set("state", u.searchParams.get("state") + (current?.tamperState ? "x" : ""));
    res.writeHead(302, { location: back.toString() }).end();
  } else if (u.pathname === "/token" && req.method === "POST") {
    let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
      const p = new URLSearchParams(b); const c = codes.get(p.get("code"));
      const crypto = require("node:crypto");
      const pkceOk = c && crypto.createHash("sha256").update(p.get("code_verifier") || "").digest("base64url") === c.challenge;
      if (!c || !pkceOk || p.get("client_secret") !== "sec" || p.get("client_id") !== "cid") { res.writeHead(400).end("{}"); return; }
      codes.delete(p.get("code"));
      const payload = { iss: "https://accounts.google.com", aud: "cid", exp: Math.floor(Date.now() / 1000) + 600, nonce: c.nonce, email_verified: true, ...c.claims };
      const jwt = `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id_token: jwt }));
    });
  } else res.writeHead(404).end();
});

const mails = () => (fs.existsSync(OUTBOX) ? fs.readFileSync(OUTBOX, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

(async () => {
  fs.writeFileSync(OUTBOX, "");
  await new Promise((r) => mock.listen(4010, r));
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (opts = {}) => {
    const ctx = await browser.newContext({ ...devices["Pixel 7"], ...opts });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => { if (!/Sesi berakhir/.test(e.message)) errors.push("pageerror: " + e.message); }); // 401 setelah tes memaksa logout via API itu wajar
    page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
    return { ctx, page };
  };
  // setelah logout lewat API, halaman yang masih terbuka mengalihkan dirinya ke /login; goto bisa bertabrakan (ERR_ABORTED)
  const gotoLogin = async (p) => { for (let i = 0; i < 3; i++) { try { await p.goto(BASE + "/login"); return; } catch (e) { if (!/ERR_ABORTED|interrupted/.test(String(e))) throw e; await p.waitForTimeout(800); } } await p.goto(BASE + "/login"); };
  const me = async (page) => (await page.request.get(BASE + "/api/auth/me")).json();

  // ================= Google: pengguna baru =================
  let { ctx, page } = await newPage();
  await gotoLogin(page);
  await page.waitForSelector("text=Masuk dengan Google");
  ok(true, "tombol Google tampil di halaman masuk (Google dikonfigurasi)");
  await page.screenshot({ path: `${SHOTS}/t7-login.png` });
  const gEmail = `google${stamp}@example.com`;
  current = { sub: "g-" + stamp, email: gEmail, name: "Gina Google" };
  await page.click("text=Masuk dengan Google");
  await page.waitForURL("**/dashboard");
  let u1 = await me(page);
  ok(u1.email === gEmail && u1.name === "Gina Google", `akun baru dibuat dari Google (${u1.email}, nama ${u1.name})`);
  await page.request.post(BASE + "/api/accounts", { data: { name: "BCA", type: "bank", initial_balance: 1000000 } });

  // keluar lalu masuk lagi dengan identitas yang sama -> akun yang sama, data tetap
  await page.request.post(BASE + "/api/auth/logout", { data: {} });
  await gotoLogin(page);
  await page.click("text=Masuk dengan Google");
  await page.waitForURL("**/dashboard");
  const u1b = await me(page);
  ok(u1b.id === u1.id, "masuk Google kedua kali = akun yang sama");
  const refs = await (await page.request.get(BASE + "/api/ref")).json();
  ok(refs.accounts.some((a) => a.name === "BCA"), "data akun tetap ada");

  // ================= Google: akun yang sudah terdaftar dengan email =================
  const e2 = `lama${stamp}@example.com`;
  const second = await newPage();
  await second.page.goto(BASE + "/register");
  await second.page.fill("#name", "Lama"); await second.page.fill("#email", e2); await second.page.fill("#password", "rahasia123");
  await second.page.click("button[type=submit]");
  await second.page.waitForURL("**/dashboard");
  const old = await me(second.page);
  await second.page.request.post(BASE + "/api/accounts", { data: { name: "Dompet Lama", type: "cash", initial_balance: 50000 } });
  await second.page.request.post(BASE + "/api/auth/logout", { data: {} });
  current = { sub: "g-lama-" + stamp, email: e2.toUpperCase(), name: "Nama Dari Google" };
  await gotoLogin(second.page);
  await second.page.click("text=Masuk dengan Google");
  await second.page.waitForURL("**/dashboard");
  const linked = await me(second.page);
  ok(linked.id === old.id, "email Google cocok akun lama → ditautkan ke akun yang sama (bukan akun baru)");
  ok((await (await second.page.request.get(BASE + "/api/ref")).json()).accounts.some((a) => a.name === "Dompet Lama"), "data akun lama tetap utuh setelah ditautkan");
  // kata sandi lama masih bisa dipakai
  await second.page.request.post(BASE + "/api/auth/logout", { data: {} });
  const rl = await second.page.request.post(BASE + "/api/auth/login", { data: { email: e2, password: "rahasia123" } });
  ok(rl.ok(), "setelah ditautkan, login email+kata sandi lama tetap berfungsi");

  // ================= Google: penolakan =================
  const bad = await newPage();
  current = { sub: "x", email: `tamper${stamp}@example.com`, name: "T", tamperState: true };
  await bad.page.goto(BASE + "/api/auth/google");
  await bad.page.waitForURL("**/login?error=google_failed");
  ok(true, "state yang dimanipulasi ditolak");
  ok(!(await (await bad.page.request.get(BASE + "/api/auth/me")).ok()), "tanpa sesi setelah state ditolak");
  current = { sub: "y", email: `unver${stamp}@example.com`, email_verified: false };
  await bad.page.goto(BASE + "/api/auth/google");
  await bad.page.waitForURL("**/login?error=google_failed");
  ok(true, "email Google belum terverifikasi ditolak");
  current = { sub: "z", email: `aud${stamp}@example.com`, aud: "bukan-cid" };
  await bad.page.goto(BASE + "/api/auth/google");
  await bad.page.waitForURL("**/login?error=google_failed");
  ok(true, "audiens token salah ditolak");
  await bad.page.goto(BASE + "/api/auth/google/callback?code=abc&state=zzz");
  await bad.page.waitForURL("**/login?error=google_failed");
  ok(true, "callback tanpa cookie state ditolak");
  await bad.page.goto(BASE + "/api/auth/google?next=https://evil.com");
  current = { sub: "n" + stamp, email: `next${stamp}@example.com`, name: "N" };
  await bad.page.goto(BASE + "/api/auth/google?next=//evil.com");
  await bad.page.waitForURL("**/dashboard");
  ok(new URL(bad.page.url()).host === "localhost:3000", "parameter next eksternal tidak dipakai (anti open-redirect)");

  // ================= Lupa kata sandi =================
  const e3 = `lupa${stamp}@example.com`;
  const f = await newPage();
  await f.page.goto(BASE + "/register");
  await f.page.fill("#name", "Lupa"); await f.page.fill("#email", e3); await f.page.fill("#password", "sandiLama123");
  await f.page.click("button[type=submit]");
  await f.page.waitForURL("**/dashboard");
  const lupa = await me(f.page);
  // sesi di perangkat lain (konteks lain)
  const other = await newPage();
  await other.page.request.post(BASE + "/api/auth/login", { data: { email: e3, password: "sandiLama123" } });
  ok((await other.page.request.get(BASE + "/api/auth/me")).ok(), "perangkat lain sedang login");
  await f.page.request.post(BASE + "/api/auth/logout", { data: {} });

  await gotoLogin(f.page);
  await f.page.click("text=Lupa kata sandi?");
  await f.page.waitForURL("**/forgot-password");
  await f.page.fill("#email", e3);
  await f.page.click("button[type=submit]");
  await f.page.waitForSelector("text=Periksa email Anda");
  await f.page.screenshot({ path: `${SHOTS}/t7-forgot-sent.png` });
  let m = mails().filter((x) => x.to === e3);
  ok(m.length === 1 && /reset-password\?token=/.test(m[0].text), "email reset terkirim ke outbox dengan tautan");
  const link = m[0].text.match(/https?:\/\/\S+reset-password\?token=[\w-]+/)[0];
  ok(link.startsWith("http://localhost:3000/"), "tautan memakai APP_URL (bukan header Host)");
  const tokenDb = require("node:crypto");
  // email tak terdaftar: respons identik, tidak ada email
  const before = mails().length;
  const unk = await f.page.request.post(BASE + "/api/auth/forgot", { data: { email: `nonexist${stamp}@example.com` } });
  const reg = await f.page.request.post(BASE + "/api/auth/forgot", { data: { email: e3 } });
  ok((await unk.text()) === (await reg.text()) && unk.status() === 200, "jawaban sama untuk email terdaftar & tidak terdaftar (anti enumerasi)");
  ok(mails().length === before + 1, "email tidak terdaftar tidak dikirimi email");
  m = mails().filter((x) => x.to === e3);
  const link2 = m[m.length - 1].text.match(/https?:\/\/\S+reset-password\?token=[\w-]+/)[0];
  // tautan lama tidak berlaku setelah ada permintaan baru
  await f.page.goto(link);
  await f.page.waitForSelector("text=Tautan tidak berlaku");
  ok(true, "tautan lama hangus saat tautan baru diminta");

  await f.page.goto(link2);
  await f.page.fill("#password", "sandiBaru456"); await f.page.fill("#confirm", "tidakSama");
  await f.page.click("button[type=submit]");
  await f.page.waitForTimeout(500);
  ok(/reset-password/.test(f.page.url()), "konfirmasi kata sandi berbeda ditolak");
  await f.page.fill("#confirm", "sandiBaru456");
  await f.page.click("button[type=submit]");
  await f.page.waitForURL("**/login");
  ok(true, "reset berhasil → diarahkan ke halaman masuk");
  const oldPw = await f.page.request.post(BASE + "/api/auth/login", { data: { email: e3, password: "sandiLama123" } });
  ok(oldPw.status() === 401, "kata sandi lama tidak lagi berlaku");
  const newPw = await f.page.request.post(BASE + "/api/auth/login", { data: { email: e3, password: "sandiBaru456" } });
  ok(newPw.ok() && (await newPw.json()).id === lupa.id, "kata sandi baru berlaku di akun yang sama");
  ok((await other.page.request.get(BASE + "/api/auth/me")).status() === 401, "sesi di perangkat lain dicabut setelah reset");
  await f.page.goto(link2);
  await f.page.waitForSelector("text=Tautan tidak berlaku");
  ok(true, "tautan sekali pakai (tidak bisa dipakai ulang)");
  const weak = await f.page.request.post(BASE + "/api/auth/reset", { data: { token: "x".repeat(30), password: "pendek" } });
  ok(weak.status() === 400, "kata sandi < 8 karakter ditolak");

  // ================= Akun Google-saja membuat kata sandi lewat reset =================
  await f.page.request.post(BASE + "/api/auth/logout", { data: {} });
  await f.page.request.post(BASE + "/api/auth/forgot", { data: { email: gEmail } });
  const gm = mails().filter((x) => x.to === gEmail);
  ok(gm.length === 1, "akun Google-saja bisa meminta tautan reset");
  const glink = gm[0].text.match(/https?:\/\/\S+reset-password\?token=[\w-]+/)[0];
  const noPwLogin = await f.page.request.post(BASE + "/api/auth/login", { data: { email: gEmail, password: "apa-saja" } });
  ok(noPwLogin.status() === 401, "akun Google-saja belum bisa login dengan kata sandi");
  await f.page.goto(glink);
  await f.page.fill("#password", "sandiGoogle789"); await f.page.fill("#confirm", "sandiGoogle789");
  await f.page.click("button[type=submit]");
  await f.page.waitForURL("**/login");
  const gl = await f.page.request.post(BASE + "/api/auth/login", { data: { email: gEmail, password: "sandiGoogle789" } });
  ok(gl.ok() && (await gl.json()).id === u1.id, "akun Google kini juga bisa masuk dengan email+kata sandi");

  // ================= Pembatas laju =================
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await f.page.request.post(BASE + "/api/auth/forgot", { data: { email: `limit${stamp}@example.com` } })).status();
  ok(last === 429, "permintaan reset dibatasi (429 setelah 5 per jam per email)");

  // ================= Desktop & mobile =================
  const noOverflow = async (p, name) => ok(!(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `tanpa horizontal scroll: ${name}`);
  const d = await newPage({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  for (const p of ["/login", "/register", "/forgot-password", "/reset-password?token=abc"]) {
    await d.page.goto(BASE + p); await d.page.waitForTimeout(500); await noOverflow(d.page, "desktop " + p);
  }
  await d.page.goto(BASE + "/register"); await d.page.waitForSelector("text=Daftar dengan Google");
  ok(true, "tombol Google juga tampil di halaman daftar");
  await d.page.screenshot({ path: `${SHOTS}/t7-register-desktop.png` });
  for (const p of ["/login", "/forgot-password"]) { await f.page.goto(BASE + p); await noOverflow(f.page, "HP " + p); }

  mock.close();
  console.log("Error browser:", errors.length ? errors : "tidak ada");
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error("GAGAL: " + e.message); mock.close(); process.exit(1); });
