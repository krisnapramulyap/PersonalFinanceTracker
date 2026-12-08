// E2E Tahap 56: OAuth 2.0 Authorization Code + PKCE (Phase 11) — persetujuan, kode sekali pakai, verifier, redirect_uri, refresh.
const { chromium, request: pwRequest } = require("playwright");
const crypto = require("node:crypto");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const REDIRECT = "smartfinancetracker://oauth/callback";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const b64 = (b) => b.toString("base64url");

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 800 } });
  const p = await ctx.newPage();
  const verifier = b64(crypto.randomBytes(48));
  const challenge = b64(crypto.createHash("sha256").update(verifier).digest());
  const q = new URLSearchParams({ response_type: "code", client_id: "smart-finance-ios", redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "xyz" });

  // belum masuk → diarahkan ke login dengan parameter dipertahankan
  await p.goto(`${BASE}/oauth/authorize?${q}`);
  ok(p.url().includes("/login") && decodeURIComponent(p.url()).includes("code_challenge="), "belum masuk → login (parameter OAuth dipertahankan)");
  await p.goto(BASE + "/register");
  await p.fill("#name", "oauth"); await p.fill("#email", `oa${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.goto(`${BASE}/oauth/authorize?${q}`);
  ok(await p.locator('[data-testid="oauth-consent"]').isVisible(), "halaman persetujuan tampil");
  await p.goto(`${BASE}/oauth/authorize?${new URLSearchParams({ ...Object.fromEntries(q), redirect_uri: "https://evil.example/cb" })}`);
  ok(!(await p.locator('[data-testid="oauth-consent"]').count()) && (await p.getByRole("alert").count()) > 0, "redirect_uri tak terdaftar ditolak (tanpa pengalihan)");

  const auth = (extra = {}) => p.request.post(BASE + "/api/oauth/authorize", { headers: H, data: { client_id: "smart-finance-ios", redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "xyz", ...extra } });
  ok((await auth({ redirect_uri: "https://evil.example/cb" })).status() === 400, "API: redirect_uri tak terdaftar → 400");
  ok((await auth({ code_challenge_method: "plain" })).status() === 400, "API: hanya S256");
  const deny = await (await auth({ decision: "deny" })).json();
  ok(new URL(deny.redirect_url).searchParams.get("error") === "access_denied" && new URL(deny.redirect_url).searchParams.get("state") === "xyz", "tolak → access_denied + state");
  const al = await (await auth()).json();
  const cb = new URL(al.redirect_url);
  const code = cb.searchParams.get("code");
  ok(cb.protocol === "smartfinancetracker:" && cb.searchParams.get("state") === "xyz" && !!code, "izinkan → kode + state");

  const anon = await pwRequest.newContext(); // klien native: tanpa cookie
  const tok = (data) => anon.post(BASE + "/api/oauth/token", { form: data });
  const base = { grant_type: "authorization_code", client_id: "smart-finance-ios", redirect_uri: REDIRECT, code, code_verifier: verifier };
  const badV = await tok({ ...base, code_verifier: b64(crypto.randomBytes(48)) });
  ok(badV.status() === 400 && (await badV.json()).error === "invalid_grant", "verifier salah ditolak");
  const again = await tok(base);
  ok(again.status() === 400, "kode hangus setelah percobaan salah (sekali pakai)");

  const al2 = new URL((await (await auth()).json()).redirect_url).searchParams.get("code");
  const wrongRedirect = await tok({ ...base, code: al2, redirect_uri: "smartfinancetracker://other" });
  ok(wrongRedirect.status() === 400, "redirect_uri berbeda ditolak");

  const al3 = new URL((await (await auth()).json()).redirect_url).searchParams.get("code");
  const good = await tok({ ...base, code: al3 });
  const gj = await good.json();
  ok(good.ok() && gj.token_type === "Bearer" && gj.access_token && gj.refresh_token && gj.expires_in > 0, "kode + verifier benar → access & refresh token");
  ok((await tok({ ...base, code: al3 })).status() === 400, "kode tidak bisa dipakai dua kali");
  const me = await anon.get(BASE + "/api/ref", { headers: { authorization: `Bearer ${gj.access_token}` } });
  ok(me.ok(), "access token berfungsi sebagai Bearer");
  const rf = await tok({ grant_type: "refresh_token", refresh_token: gj.refresh_token });
  const rj = await rf.json();
  ok(rf.ok() && rj.refresh_token && rj.refresh_token !== gj.refresh_token, "refresh token dirotasi");
  ok((await tok({ grant_type: "refresh_token", refresh_token: gj.refresh_token })).status() === 400, "refresh token lama (reuse) ditolak");
  const meta = await (await anon.get(BASE + "/.well-known/oauth-authorization-server")).json();
  ok(meta.code_challenge_methods_supported?.[0] === "S256" && meta.token_endpoint.endsWith("/api/oauth/token"), "metadata OAuth tersedia");
  await browser.close();
})();
