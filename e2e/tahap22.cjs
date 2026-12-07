// E2E Tahap 22: /api/v1 + autentikasi Bearer untuk klien native (tanpa cookie).
const BASE = "http://localhost:3000";
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const J = { "content-type": "application/json" };

(async () => {
  const email = `native${stamp}@example.com`, password = "rahasia123";
  // akun dibuat lewat API daftar biasa (cookie tidak dipakai setelahnya)
  let r = await fetch(BASE + "/api/auth/register", { method: "POST", headers: J, body: JSON.stringify({ name: "Native", email, password }) });
  ok(r.ok, "akun dibuat");

  r = await fetch(BASE + "/api/v1/auth/token", { method: "POST", headers: J, body: JSON.stringify({ email, password: "salah-salah" }) });
  ok(r.status === 401, "token: kata sandi salah ditolak (401)");

  r = await fetch(BASE + "/api/v1/auth/token", { method: "POST", headers: J, body: JSON.stringify({ email, password }) });
  const tok = await r.json();
  ok(r.ok && tok.token_type === "Bearer" && typeof tok.token === "string" && tok.token.length >= 30, "token diterbitkan");
  ok(!r.headers.get("set-cookie"), "tanpa cookie pada penerbitan token");
  ok(r.headers.get("cache-control") === "no-store", "respons token tidak di-cache");
  const A = { authorization: `Bearer ${tok.token}`, ...J };

  r = await fetch(BASE + "/api/v1/ref");
  ok(r.status === 401, "tanpa token: 401");
  r = await fetch(BASE + "/api/v1/ref", { headers: { authorization: "Bearer " + "x".repeat(40) } });
  ok(r.status === 401, "token palsu: 401");

  r = await fetch(BASE + "/api/v1/ref", { headers: A });
  const ref = await r.json();
  ok(r.ok && Array.isArray(ref.accounts) && ref.accounts.length > 0, "v1/ref dengan Bearer berisi rekening");
  ok((await (await fetch(BASE + "/api/ref", { headers: A })).json()).accounts.length === ref.accounts.length, "/api dan /api/v1 mengembalikan data yang sama");

  const cat = ref.categories.find((c) => c.kind === "expense");
  const clientRef = require("crypto").randomUUID();
  const body = JSON.stringify({ client_ref: clientRef, account_id: ref.accounts[0].id, category_id: cat.id, kind: "expense", amount: 12345, description: "dari klien native", occurred_at: new Date().toISOString() });
  r = await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body });
  ok(r.ok, "v1/entries: transaksi dibuat");
  const r2 = await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body });
  ok(r2.ok, "kirim ulang client_ref yang sama tidak error");
  const list = await (await fetch(BASE + "/api/v1/transactions", { headers: A })).json();
  const rows = (list.rows ?? list.transactions ?? list).filter?.((t) => t.description === "dari klien native") ?? [];
  ok(rows.length === 1, "tidak ada transaksi ganda (idempotensi) → " + rows.length);

  r = await fetch(BASE + "/api/v1/auth/me", { headers: A });
  ok(r.ok && (await r.json()).email === email, "v1/auth/me mengenali pemilik token");

  r = await fetch(BASE + "/api/v1/auth/logout", { method: "POST", headers: A });
  ok(r.ok, "logout dengan token");
  r = await fetch(BASE + "/api/v1/ref", { headers: A });
  ok(r.status === 401, "setelah logout token tidak berlaku (401)");
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
