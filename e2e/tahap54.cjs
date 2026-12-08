// E2E Tahap 54: impor email bank — sambung Gmail (Google tiruan), sinkron, deteksi duplikat, konfirmasi sekali, putuskan.
const { chromium } = require("playwright");
const http = require("http");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

const b64 = (s) => Buffer.from(s).toString("base64url");
const mail = (id, from, subject, text) => [id, { id, internalDate: String(Date.now() - 60_000), payload: { mimeType: "text/plain", body: { data: b64(text) }, headers: [{ name: "From", value: from }, { name: "Subject", value: subject }] } }];
const pay = "Pembayaran berhasil.\nDari rekening ****1234\nMerchant: Kopi Uji\nTotal Bayar: Rp45.000\nNo. Referensi: UJI123456";
// urutan seperti Gmail: terbaru dulu
const MAILS = new Map([
  mail("m4", "Penipu <a@bca.co.id.contoh.test>", "Pembayaran", pay),
  mail("m3", "info@klikbca.com", "Kode OTP", "Pembayaran Rp1.000, kode 123456"),
  mail("m2", "info@klikbca.com", "Salinan notifikasi", pay),
  mail("m1", "info@klikbca.com", "Notifikasi transaksi", pay),
]);
let revoked = 0, challenge = "";

const google = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const send = (s, o) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/token") {
      const f = new URLSearchParams(body);
      if (f.get("grant_type") === "authorization_code") {
        const good = f.get("code") === "kode-uji" && require("crypto").createHash("sha256").update(f.get("code_verifier")).digest("base64url") === challenge;
        return good ? send(200, { access_token: "akses", refresh_token: "segar-uji" }) : send(400, { error: "invalid_grant" });
      }
      return f.get("refresh_token") === "segar-uji" && !revoked ? send(200, { access_token: "akses" }) : send(400, { error: "invalid_grant" });
    }
    if (url.pathname === "/revoke") { revoked++; return send(200, {}); }
    if (req.headers.authorization !== "Bearer akses") return send(401, {});
    if (url.pathname === "/gmail/v1/users/me/profile") return send(200, { emailAddress: "uji@contoh.test" });
    if (url.pathname === "/gmail/v1/users/me/messages") return send(200, { messages: [...MAILS.keys()].map((id) => ({ id })) });
    const m = MAILS.get(url.pathname.split("/").pop());
    return m ? send(200, m) : send(404, {});
  });
});

async function register(browser, tag) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", tag); await p.fill("#email", `${tag}${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]"); await p.waitForURL("**/dashboard");
  const api = async (method, path, data) => {
    const r = await ctx.request.fetch(BASE + "/api/" + path, { method, data, headers: H, maxRedirects: 0 });
    return { status: r.status(), headers: r.headers(), body: await r.json().catch(() => null) };
  };
  return { ctx, api };
}

(async () => {
  await new Promise((r) => google.listen(4020, r));
  const browser = await chromium.launch();
  const a = await register(browser, "mailA"), b = await register(browser, "mailB");
  const acc = (await a.api("POST", "accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).body;

  // akun baru sudah punya rekening bawaan: cari rekening uji lewat id
  const balance = async () => (await a.api("GET", "ref")).body.accounts.find((x) => x.id === acc.id).balance;

  const start = new URL((await a.api("POST", "email-integrations/gmail/start")).body.url);
  challenge = start.searchParams.get("code_challenge");
  const state = start.searchParams.get("state");
  ok(start.searchParams.get("scope") === "https://www.googleapis.com/auth/gmail.readonly", "hanya meminta izin baca Gmail");
  const cb = await a.api("GET", `email-integrations/gmail/callback?code=kode-uji&state=${state}`);
  ok(cb.status === 302 && cb.headers.location.startsWith("sftracker://gmail?code=kode-uji"), "callback hanya meneruskan ke aplikasi");
  ok((await b.api("POST", "email-integrations/gmail/connect", { code: "kode-uji", state })).status === 400, "state milik akun lain ditolak");
  const connected = (await a.api("POST", "email-integrations/gmail/connect", { code: "kode-uji", state })).body;
  ok(connected.connected && connected.email === "uji@contoh.test" && !JSON.stringify(connected).includes("segar-uji"), "tersambung tanpa membocorkan token");

  const first = (await a.api("POST", "email-integrations/gmail/sync")).body;
  ok(first.added === 2, "hanya email bank bertransaksi yang masuk (OTP dan pengirim palsu diabaikan)");
  ok((await a.api("POST", "email-integrations/gmail/sync")).body.added === 0, "sinkron ulang tidak menggandakan");
  let items = (await a.api("GET", "email-integrations/imports")).body.items;
  ok(items.length === 2 && items.filter((i) => i.status === "possible_duplicate").length === 1, "notifikasi ganda ditandai");
  ok((await b.api("GET", "email-integrations/imports")).body.items.length === 0, "akun lain tidak melihat impor");
  ok((await balance()) === 1000000, "saldo tidak berubah sebelum dikonfirmasi");

  const item = items.find((i) => i.status === "needs_review");
  ok(item.amount === 45000 && item.kind === "expense" && item.last4 === "1234" && item.account_id === null, "isi terbaca");
  const category = (await a.api("GET", "ref")).body.categories.find((c) => c.kind === "expense").id;
  const entry = { client_ref: item.id, kind: "expense", amount: 45000, account_id: acc.id, category_id: category, occurred_at: item.occurred_at, source: "import" };
  await a.api("POST", "entries", entry);
  await a.api("POST", "entries", entry);
  ok((await balance()) === 955000, "konfirmasi ganda tetap satu transaksi");
  ok((await b.api("PATCH", `email-integrations/imports/${item.id}`, { status: "ignored" })).status === 404, "akun lain tidak bisa mengubah impor");
  await a.api("PATCH", `email-integrations/imports/${item.id}`, { status: "confirmed", account_id: acc.id });
  items = (await a.api("GET", "email-integrations/imports")).body.items;
  ok(items.length === 1 && items[0].status === "possible_duplicate" && items[0].account_id === acc.id, "sisa ditandai duplikat dan rekening disarankan");

  const off = (await a.api("DELETE", "email-integrations/gmail?data=1")).body;
  ok(off.revoked === true && revoked === 1, "izin dicabut di Google");
  ok((await a.api("GET", "email-integrations")).body.connected === false, "koneksi terhapus");
  ok((await a.api("GET", "email-integrations/imports")).body.items.length === 0, "data impor terhapus");
  ok((await a.api("POST", "email-integrations/gmail/sync")).status === 400, "tidak bisa sinkron setelah diputus");

  await browser.close();
  google.close();
})();
