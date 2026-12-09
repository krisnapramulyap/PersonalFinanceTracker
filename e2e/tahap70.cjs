// E2E Tahap 70: masuk dengan Google dari aplikasi iOS (POST /api/auth/google/native) memakai Google tiruan.
// Server: GOOGLE_IOS_CLIENT_ID=123-uji.apps.googleusercontent.com GOOGLE_TOKEN_URL=http://localhost:4010/token
const http = require("node:http");
const crypto = require("node:crypto");
const BASE = "http://localhost:3000";
const CLIENT = "123-uji.apps.googleusercontent.com";
const REDIRECT = "com.googleusercontent.apps.123-uji:/oauth2redirect";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const stamp = Date.now();
const codes = new Map();

const mock = http.createServer((req, res) => {
  let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
    const p = new URLSearchParams(b); const c = codes.get(p.get("code"));
    if (!c || p.get("client_id") !== CLIENT || p.get("redirect_uri") !== REDIRECT || p.get("client_secret") ||
        crypto.createHash("sha256").update(p.get("code_verifier") || "").digest("base64url") !== c.challenge) { res.writeHead(400).end("{}"); return; }
    codes.delete(p.get("code"));
    const payload = { iss: "https://accounts.google.com", aud: CLIENT, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, ...c.claims };
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id_token: `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s` }));
  });
});

/** Meniru yang dilakukan aplikasi: verifier + nonce, "Google" memberi kode, kode dikirim ke server. */
async function signIn(claims, patch = {}) {
  const verifier = crypto.randomBytes(32).toString("base64url"), nonce = crypto.randomBytes(32).toString("base64url");
  const code = "k" + crypto.randomBytes(8).toString("hex");
  codes.set(code, { challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), claims: { nonce, ...claims } });
  const res = await fetch(BASE + "/api/v1/auth/google/native", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier, nonce, device_name: "iPhone uji", ...patch }),
  });
  return { status: res.status, cookie: res.headers.get("set-cookie"), body: await res.json() };
}
const me = async (token) => (await fetch(BASE + "/api/v1/auth/me", { headers: { authorization: `Bearer ${token}` } })).json();

(async () => {
  await new Promise((r) => mock.listen(4010, r));
  const providers = await (await fetch(BASE + "/api/auth/providers")).json();
  ok(providers.google_ios_client_id === CLIENT, "providers memberi client ID iOS");

  const who = { sub: `ios-${stamp}`, email: `gios${stamp}@example.com`, name: "Pengguna iOS" };
  const first = await signIn(who);
  ok(first.status === 200 && !!first.body.token && !!first.body.refresh_token && !first.cookie, "akun baru: dapat token perangkat, tanpa cookie");
  const a = await me(first.body.token);
  ok(JSON.stringify(a).includes(who.email), "token berlaku untuk email Google");

  const again = await signIn(who);
  ok(again.status === 200 && JSON.stringify(await me(again.body.token)) === JSON.stringify(a), "masuk lagi: akun yang sama");

  const reg = await fetch(BASE + "/api/auth/register", { method: "POST", headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ name: "Lama", email: `lama${stamp}@example.com`, password: "rahasia123" }) });
  ok(reg.ok, "akun email dibuat");
  const linked = await signIn({ sub: `lama-${stamp}`, email: `lama${stamp}@example.com` });
  ok(linked.status === 200 && JSON.stringify(await me(linked.body.token)).includes(`lama${stamp}@example.com`), "email yang sama ditautkan");

  ok((await signIn(who, { nonce: "x".repeat(43) })).status === 401, "nonce berbeda ditolak");
  ok((await signIn(who, { code_verifier: "y".repeat(43) })).status === 401, "verifier salah ditolak");
  ok((await signIn({ ...who, email_verified: false })).status === 401, "email belum terverifikasi ditolak");
  ok((await signIn({ ...who, aud: "orang-lain" })).status === 401, "audiens lain ditolak");
  const native = await fetch(BASE + "/api/v1/auth/register", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Baru", email: `baru${stamp}@example.com`, password: "rahasia123", no_session: true }) });
  ok(native.ok && !native.headers.get("set-cookie")?.includes("sft_session"), "daftar dari aplikasi: akun dibuat tanpa sesi web");
  const short = await fetch(BASE + "/api/v1/auth/register", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Baru", email: `pendek${stamp}@example.com`, password: "1234567", no_session: true }) });
  ok(short.status === 400, "aturan kata sandi minimal 8 tetap berlaku");
  mock.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
