// E2E Tahap 60: sambungan Gmail baca-saja (Phase 9) dengan Google/Gmail TIRUAN di :4011.
// Butuh server dengan: GMAIL_CLIENT_ID=cid GMAIL_CLIENT_SECRET=sec GMAIL_AUTH_URL=http://localhost:4011/auth GMAIL_TOKEN_URL=http://localhost:4011/token
//   GMAIL_REVOKE_URL=http://localhost:4011/revoke GMAIL_API_BASE=http://localhost:4011 APP_URL=http://localhost:3000 AI_KEY_VAULT_SECRET=(>=32 karakter)
const { chromium } = require("playwright");
const http = require("node:http");
const crypto = require("node:crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");

const codes = new Map(); const state = { revoked: false, revokeCalls: 0, listCalls: 0, scopes: [] };
const msg = (id, from, subject, body) => ({ id, internalDate: String(Date.now() - 3600_000), payload: { mimeType: "text/plain", headers: [{ name: "From", value: from }, { name: "Subject", value: subject }], body: { data: b64(body) } } });
const MSGS = {
  m1: msg("m1", "BCA <noreply@bca.co.id>", "Transaksi berhasil", "Pembayaran sebesar Rp 75.000 di Kopi Kenangan menggunakan kartu debit BCA. Ref 111222333"),
  m2: msg("m2", "Promo <promo@toko.id>", "Diskon besar", "Dapatkan diskon spesial akhir pekan ini, tanpa angka transaksi."),
  m3: msg("m3", "Jago <info@jago.com>", "Dana masuk", "Dana masuk sebesar Rp 200.000 dari Budi ke rekening Anda. Ref 444555666"),
};
const mock = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:4011");
  const json = (code, o) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(o));
  if (u.pathname === "/auth") {
    state.scopes.push(u.searchParams.get("scope"));
    if (u.searchParams.get("client_id") !== "cid") return res.writeHead(400).end();
    const code = "gc" + crypto.randomBytes(6).toString("hex");
    codes.set(code, u.searchParams.get("code_challenge"));
    const back = new URL(u.searchParams.get("redirect_uri"));
    back.searchParams.set("code", code); back.searchParams.set("state", u.searchParams.get("state"));
    return res.writeHead(302, { location: back.toString() }).end();
  }
  if (u.pathname === "/token" && req.method === "POST") {
    let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
      const p = new URLSearchParams(b);
      if (p.get("client_secret") !== "sec" || p.get("client_id") !== "cid") return json(401, { error: "invalid_client" });
      if (p.get("grant_type") === "authorization_code") {
        const ch = codes.get(p.get("code"));
        const good = ch && crypto.createHash("sha256").update(p.get("code_verifier") || "").digest("base64url") === ch;
        if (!good) return json(400, { error: "invalid_grant" });
        codes.delete(p.get("code"));
        return json(200, { access_token: "at1", refresh_token: "rt1", expires_in: 3600 });
      }
      if (p.get("grant_type") === "refresh_token") return p.get("refresh_token") === "rt1" && !state.revoked ? json(200, { access_token: "at1", expires_in: 3600 }) : json(400, { error: "invalid_grant" });
      json(400, { error: "unsupported_grant_type" });
    });
    return;
  }
  if (u.pathname === "/revoke") { state.revokeCalls++; return json(200, {}); }
  if (req.headers.authorization !== "Bearer at1") return json(401, { error: "unauthorized" });
  if (u.pathname === "/gmail/v1/users/me/profile") return json(200, { emailAddress: "tester@gmail.com" });
  if (u.pathname === "/gmail/v1/users/me/messages") { state.listCalls++; return json(200, { messages: [{ id: "m1" }, { id: "m2" }, { id: "m3" }] }); }
  const m = u.pathname.match(/\/gmail\/v1\/users\/me\/messages\/(\w+)$/);
  if (m && MSGS[m[1]]) return json(200, MSGS[m[1]]);
  res.writeHead(404).end();
});

(async () => {
  await new Promise((r) => mock.listen(4011, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "gm"); await p.fill("#email", `gm${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  await p.goto(BASE + "/kotak-masuk");
  await p.waitForSelector('[data-testid="gm-connect"]');
  ok(true, "tombol Hubungkan Gmail tampil (server dikonfigurasi)");
  await p.click('[data-testid="gm-connect"] button');
  await p.waitForSelector('[data-testid="gm-connected"]', { timeout: 20000 });
  ok(state.scopes[0] === "https://www.googleapis.com/auth/gmail.readonly", "scope hanya gmail.readonly");
  ok((await p.locator('[data-testid="gm-connected"]').innerText()).includes("tester@gmail.com"), "tersambung sebagai tester@gmail.com");

  await p.waitForSelector('[data-testid="inbox-item"]');
  const l = await get("/api/inbox");
  ok(l.items.length === 2 && l.items.every((i) => i.source === "gmail"), "sinkron pertama: 2 draf dari 3 email (promo diabaikan)");
  ok(l.items.some((i) => i.draft.amount === 75000 && i.draft.kind === "expense") && l.items.some((i) => i.draft.amount === 200000 && i.draft.kind === "income"), "nominal & arah benar");
  ok((await get("/api/transactions?limit=10")).rows.length === 0, "draf TIDAK menjadi transaksi sebelum dikonfirmasi");
  const status = await get("/api/inbox/connect");
  ok(JSON.stringify(status).indexOf("rt1") < 0 && status.gmail.connected, "status tidak membocorkan token");

  const s2 = await (await p.request.post(BASE + "/api/inbox/sync", { data: {}, headers: H })).json();
  ok(s2.created === 0 && (await get("/api/inbox")).items.length === 2, "sinkron ulang idempoten (tanpa draf ganda)");

  // pengguna lain tidak punya sambungan
  const b = await browser.newContext(); const bp = await b.newPage();
  await bp.goto(BASE + "/register");
  await bp.fill("#name", "gm2"); await bp.fill("#email", `gmb${Date.now()}@example.com`); await bp.fill("#password", "rahasia123");
  await bp.click("button[type=submit]"); await bp.waitForURL("**/dashboard");
  ok((await (await bp.request.get(BASE + "/api/inbox/connect")).json()).gmail.connected === false, "pengguna lain tidak melihat sambungan");
  ok((await bp.request.post(BASE + "/api/inbox/sync", { data: {}, headers: H })).status() === 409, "pengguna lain: sinkron ditolak (belum tersambung)");

  // izin dicabut di Google → perlu hubungkan ulang
  state.revoked = true;
  const s3 = await p.request.post(BASE + "/api/inbox/sync", { data: {}, headers: H });
  ok(s3.status() === 409 && (await s3.json()).code === "needs_reauth", "izin dicabut → needs_reauth");
  ok((await get("/api/inbox/connect")).gmail.status === "needs_reauth", "status needs_reauth tersimpan");
  state.revoked = false;

  // hubungkan ulang, lalu putuskan
  await p.goto(BASE + "/api/inbox/connect/gmail");
  await p.waitForURL("**/kotak-masuk**");
  ok((await get("/api/inbox/connect")).gmail.status === "active", "hubungkan ulang → aktif");
  p.on("dialog", (d) => d.accept());
  await p.goto(BASE + "/kotak-masuk");
  await p.click('[data-testid="gm-disconnect"]');
  await p.getByRole("button", { name: "Putuskan" }).last().click();
  for (let i = 0; i < 20 && (await get("/api/inbox/connect")).gmail.connected; i++) await p.waitForTimeout(300);
  ok((await get("/api/inbox/connect")).gmail.connected === false, "diputuskan: token dihapus");
  ok(state.revokeCalls === 1, "izin dicabut di Google saat memutuskan");
  ok((await get("/api/inbox")).items.length === 2, "draf yang ada tetap tersimpan");
  mock.close(); await browser.close();
})();
