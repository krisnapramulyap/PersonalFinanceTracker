// E2E Tahap 50: sesi perangkat — login token (akses pendek + refresh), rotasi refresh, deteksi pemakaian ulang, daftar & cabut sesi, UI.
const { chromium, request: pwRequest } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  const email = `dev${Date.now()}@example.com`;
  await p.goto(BASE + "/register");
  await p.fill("#name", "perangkat"); await p.fill("#email", email); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const api = ctx.request;
  const bare = await pwRequest.newContext();
  const bearer = (t) => ({ authorization: `Bearer ${t}` });

  const login = await bare.post(BASE + "/api/auth/token", { data: { email, password: "rahasia123", device_name: "iPhone Uji" } });
  const L = await login.json();
  ok(login.ok() && L.token && L.refresh_token && L.refresh_expires_at, "login token mengembalikan token akses + refresh token");
  const exp = new Date(L.expires_at).getTime() - Date.now();
  ok(exp > 50 * 60e3 && exp <= 61 * 60e3, "token akses berumur ±1 jam");
  ok((await bare.get(BASE + "/api/auth/me", { headers: bearer(L.token) })).ok(), "token akses dapat dipakai (Bearer)");

  const list = await (await bare.get(BASE + "/api/auth/sessions", { headers: bearer(L.token) })).json();
  const me = list.sessions.find((s) => s.current);
  ok(me && me.kind === "device" && me.label === "iPhone Uji", "daftar sesi: perangkat ini ditandai & berlabel");
  ok(!JSON.stringify(list).includes(L.token) && !JSON.stringify(list).includes(L.refresh_token), "daftar sesi tidak memuat token");
  ok(list.sessions.some((s) => s.kind === "web"), "sesi web (peramban) ikut terdaftar");

  const r1 = await (await bare.post(BASE + "/api/auth/refresh", { data: { refresh_token: L.refresh_token } })).json();
  ok(r1.token && r1.refresh_token && r1.token !== L.token && r1.refresh_token !== L.refresh_token, "refresh menghasilkan token & refresh token baru (rotasi)");
  ok((await bare.get(BASE + "/api/auth/me", { headers: bearer(L.token) })).status() === 401, "token akses lama tidak berlaku setelah refresh");
  ok((await bare.get(BASE + "/api/auth/me", { headers: bearer(r1.token) })).ok(), "token akses baru berlaku");
  const bad = await bare.post(BASE + "/api/auth/refresh", { data: { refresh_token: "x".repeat(43) } });
  ok(bad.status() === 401, "refresh token asal-asalan ditolak");

  // pemakaian ulang refresh token lama => seluruh sesi dicabut
  const reuse = await bare.post(BASE + "/api/auth/refresh", { data: { refresh_token: L.refresh_token } });
  ok(reuse.status() === 401 && (await reuse.json()).code === "refresh_reuse", "pemakaian ulang refresh token lama terdeteksi");
  ok((await bare.get(BASE + "/api/auth/me", { headers: bearer(r1.token) })).status() === 401, "sesi dicabut setelah dugaan pencurian");

  // cabut dari peramban
  const l2 = await (await bare.post(BASE + "/api/auth/token", { data: { email, password: "rahasia123", device_name: "iPad Uji" } })).json();
  const sessions = (await (await api.get(BASE + "/api/auth/sessions")).json()).sessions;
  const ipad = sessions.find((s) => s.label === "iPad Uji");
  ok(!!ipad && !ipad.current, "peramban melihat sesi perangkat lain");
  await p.goto(BASE + "/pengaturan/perangkat");
  await p.waitForSelector('[data-testid="device-item"]');
  ok((await p.locator('[data-testid="device-current"]').count()) === 1, "UI: sesi ini ditandai 'Perangkat ini'");
  await p.locator('[data-testid="device-revoke"]').first().click();
  await p.waitForFunction(() => document.querySelectorAll('[data-testid="device-item"]').length === 1);
  ok((await bare.get(BASE + "/api/auth/me", { headers: bearer(l2.token) })).status() === 401, "UI: perangkat dikeluarkan → token tidak berlaku");
  ok((await api.delete(BASE + "/api/auth/sessions/" + crypto.randomUUID(), { headers: H })).status() === 404, "cabut sesi yang tidak ada → 404");

  const l3 = await (await bare.post(BASE + "/api/auth/token", { data: { email, password: "rahasia123" } })).json();
  const o = await (await api.delete(BASE + "/api/auth/sessions", { headers: H })).json();
  ok(o.revoked >= 1, "keluar dari semua perangkat lain");
  ok((await bare.get(BASE + "/api/auth/me", { headers: bearer(l3.token) })).status() === 401 && (await api.get(BASE + "/api/auth/me")).ok(), "sesi peramban tetap, perangkat lain keluar");
  await browser.close();
})();
