// E2E Tahap 24: /api/v1/net-worth konsisten dengan saldo rekening, utang, dan transfer.
const BASE = "http://localhost:3000";
const stamp = Date.now();
const crypto = require("crypto");
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const J = { "content-type": "application/json" };

(async () => {
  const email = `nw${stamp}@example.com`, password = "rahasia123";
  await fetch(BASE + "/api/auth/register", { method: "POST", headers: J, body: JSON.stringify({ name: "NW", email, password }) });
  const t = await (await fetch(BASE + "/api/v1/auth/token", { method: "POST", headers: J, body: JSON.stringify({ email, password }) })).json();
  const A = { authorization: `Bearer ${t.token}`, ...J };
  const get = async (p) => (await fetch(BASE + p, { headers: A })).json();

  ok((await fetch(BASE + "/api/v1/net-worth")).status === 401, "tanpa token: 401");
  const ref = await get("/api/v1/ref");
  const sum = (arr) => arr.reduce((s, a) => s + Number(a.balance), 0);
  let nw = await get("/api/v1/net-worth");
  ok(nw.net_worth === sum(ref.accounts) && nw.assets.total - nw.liabilities.total === nw.net_worth, "awal: kekayaan bersih = total saldo rekening");

  // rekening kedua + transfer: bersih tidak berubah
  const a1 = ref.accounts[0];
  const r1 = await fetch(BASE + "/api/v1/accounts", { method: "POST", headers: A, body: JSON.stringify({ name: "Bank Uji", type: "bank", initial_balance: 2000000 }) });
  ok(r1.ok, "rekening kedua dibuat");
  nw = await get("/api/v1/net-worth");
  const base = nw.net_worth;
  const ref2 = await get("/api/v1/ref");
  const b = ref2.accounts.find((a) => a.name === "Bank Uji");
  ok(base === sum(ref2.accounts), "bersih = total saldo setelah rekening baru");
  const tr = await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body: JSON.stringify({ kind: "transfer", client_ref: crypto.randomUUID(), account_id: a1.id, to_account_id: b.id, amount: 500000, occurred_at: new Date().toISOString() }) });
  ok(tr.ok, "transfer dicatat");
  const after = (await get("/api/v1/net-worth")).net_worth;
  ok(after === base, "transfer antar rekening tidak mengubah kekayaan bersih");

  // utang: pinjam 1.000.000 -> kas naik, kewajiban naik, bersih tetap
  const d = await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body: JSON.stringify({ kind: "debt_payable", person_name: "Andi", amount: 1000000, account_id: b.id, client_ref: crypto.randomUUID(), occurred_at: new Date().toISOString() }) });
  if (d.ok) {
    nw = await get("/api/v1/net-worth");
    ok(nw.liabilities.borrowed === 1000000 && nw.net_worth === base, "utang: kewajiban 1.000.000, bersih tetap");
  } else ok(false, "utang dibuat (" + d.status + ")");
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
