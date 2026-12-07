// E2E Tahap 23: sinkronisasi inkremental (/api/v1/sync): perubahan, penghapusan (tombstone), kursor, paginasi, isolasi, idempotensi.
const BASE = "http://localhost:3000";
const stamp = Date.now();
const crypto = require("crypto");
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const J = { "content-type": "application/json" };

async function login(tag) {
  const email = `sync${tag}${stamp}@example.com`, password = "rahasia123";
  await fetch(BASE + "/api/auth/register", { method: "POST", headers: J, body: JSON.stringify({ name: "Sync " + tag, email, password }) });
  const t = await (await fetch(BASE + "/api/v1/auth/token", { method: "POST", headers: J, body: JSON.stringify({ email, password }) })).json();
  return { authorization: `Bearer ${t.token}`, ...J };
}

(async () => {
  const A = await login("a"), B = await login("b");
  const sync = async (H, since, limit) => (await fetch(`${BASE}/api/v1/sync?since=${since}${limit ? "&limit=" + limit : ""}`, { headers: H })).json();

  ok((await fetch(BASE + "/api/v1/sync")).status === 401, "tanpa token: 401");
  ok((await fetch(BASE + "/api/v1/sync?since=abc", { headers: A })).status === 400, "since tidak valid: 400");

  const full = await sync(A, 0);
  const types = new Set(full.changes.map((c) => c.table));
  ok(types.has("accounts") && types.has("categories"), "sinkronisasi penuh berisi rekening dan kategori bawaan");
  ok(full.changes.every((c) => c.op === "upsert") && !full.has_more, "awal: hanya upsert, tidak ada halaman lanjutan");
  ok(full.changes.every((c, i, a) => i === 0 || a[i - 1].seq <= c.seq), "urut menurut nomor");
  const cursor0 = full.cursor;
  ok((await sync(A, cursor0)).changes.length === 0, "tanpa perubahan: kosong, kursor stabil");

  const ref = await (await fetch(BASE + "/api/v1/ref", { headers: A })).json();
  const cat = ref.categories.find((c) => c.kind === "expense");
  const mk = (desc, ref2) => JSON.stringify({ client_ref: ref2 ?? crypto.randomUUID(), account_id: ref.accounts[0].id, category_id: cat.id, kind: "expense", amount: 7000, description: desc, occurred_at: new Date().toISOString() });
  const body = mk("sync satu");
  await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body });
  await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body }); // kirim ulang: tidak ganda
  const d1 = await sync(A, cursor0);
  const tx = d1.changes.filter((c) => c.table === "transactions" && c.op === "upsert");
  ok(tx.length === 1 && tx[0].data.description === "sync satu", "transaksi baru muncul tepat sekali");
  ok(d1.changes.every((c) => c.seq > cursor0), "semua perubahan lebih baru dari kursor");
  const txId = tx[0].id;

  // ubah
  const r = await fetch(`${BASE}/api/v1/transactions/${txId}`, { method: "PATCH", headers: A, body: JSON.stringify({ account_id: ref.accounts[0].id, category_id: cat.id, amount: 9000, occurred_at: new Date().toISOString(), description: "sync diubah" }) });
  ok(r.ok, "transaksi diedit");
  const d2 = await sync(A, d1.cursor);
  const ed = d2.changes.find((c) => c.table === "transactions" && c.id === txId);
  ok(ed && ed.op === "upsert" && ed.data.description === "sync diubah", "suntingan muncul sebagai upsert");

  // hapus
  r.ok && await fetch(`${BASE}/api/v1/transactions/${txId}`, { method: "DELETE", headers: A });
  const d3 = await sync(A, d2.cursor);
  ok(d3.changes.some((c) => c.op === "delete" && c.table === "transactions" && c.id === txId), "penghapusan muncul sebagai tombstone");
  ok(!(await sync(A, 0)).changes.some((c) => c.table === "transactions" && c.id === txId && c.op === "upsert"), "sinkronisasi penuh tidak memuat baris yang sudah dihapus");

  // paginasi
  for (let i = 0; i < 5; i++) await fetch(BASE + "/api/v1/entries", { method: "POST", headers: A, body: mk("halaman " + i) });
  const seen = []; let since = d3.cursor, pages = 0, more = true;
  while (more && pages < 10) { const p = await sync(A, since, 2); seen.push(...p.changes); since = p.cursor; more = p.has_more; pages++; }
  ok(seen.filter((c) => c.table === "transactions").length === 5 && pages >= 3, `paginasi limit=2 mengumpulkan 5 transaksi dalam ${pages} halaman`);

  // isolasi
  const fb = await sync(B, 0);
  ok(!fb.changes.some((c) => c.table === "transactions"), "pengguna B tidak menerima transaksi A");
  ok(!fb.changes.some((c) => c.op === "upsert" && c.table === "accounts" && c.id === ref.accounts[0].id), "pengguna B tidak menerima rekening A");
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
