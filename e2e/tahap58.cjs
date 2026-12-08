// E2E Tahap 58: keamanan lintas-pengguna (Phase 12) — pengguna B tidak dapat membaca/mengubah data pengguna A, dan tidak bisa menyisipkan user_id.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

async function signup(browser, tag) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", tag); await p.fill("#email", `${tag}${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  return { ctx, r: ctx.request };
}

(async () => {
  const browser = await chromium.launch();
  const A = await signup(browser, "sa"); const B = await signup(browser, "sb");
  const post = (u, url, data) => u.r.post(BASE + url, { data, headers: H });

  const acc = await (await post(A, "/api/accounts", { name: "Rahasia A", type: "bank", initial_balance: 900000 })).json();
  const cat = await (await post(A, "/api/categories", { name: "Kategori A", kind: "expense" })).json();
  const inbox = await (await post(A, "/api/inbox", { text: "Pembayaran Rp 12.345 di Toko Rahasia menggunakan kartu BCA. Ref 55556666" })).json();
  await post(A, "/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 1000, account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual", description: "Privat A" });

  const bRef = await (await B.r.get(BASE + "/api/ref")).json();
  ok(!JSON.stringify(bRef).includes("Rahasia A") && !JSON.stringify(bRef).includes("Kategori A"), "B tidak melihat rekening/kategori A");
  ok((await (await B.r.get(BASE + "/api/inbox")).json()).items.length === 0, "B tidak melihat kotak masuk A");
  ok((await B.r.patch(BASE + `/api/inbox/${inbox.id}`, { data: { status: "dismissed" }, headers: H })).status() === 404, "B tidak bisa mengabaikan item kotak masuk A");
  const adjB = await B.r.get(BASE + `/api/accounts/${acc.id}/adjustments`);
  ok(!adjB.ok() || (await adjB.json()).adjustments.length === 0, "B tidak melihat riwayat penyesuaian A");
  ok((await B.r.patch(BASE + `/api/accounts/${acc.id}`, { data: { initial_balance: 1 }, headers: H })).status() !== 200, "B tidak bisa mengubah rekening A");
  ok((await B.r.delete(BASE + `/api/categories/${cat.id}`, { headers: H })).ok() && (await (await A.r.get(BASE + "/api/ref")).json()).categories.some((c) => c.id === cat.id), "B tidak bisa menghapus kategori A");
  const tx = await (await B.r.get(BASE + "/api/transactions?limit=50")).json();
  ok(!JSON.stringify(tx).includes("Privat A"), "B tidak melihat transaksi A");
  const sneaky = await post(B, "/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 1, account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual", user_id: "00000000-0000-0000-0000-000000000000" });
  ok(!sneaky.ok(), "B tidak bisa mencatat transaksi ke rekening A (user_id dari klien diabaikan)");
  ok((await (await A.r.get(BASE + "/api/net-worth")).json()).net_worth !== undefined && Number((await (await A.r.get(BASE + "/api/net-worth")).json()).net_worth) === 900000 - 1000, "kekayaan bersih A tidak terpengaruh");
  const anon = await browser.newContext();
  ok((await anon.request.get(BASE + "/api/inbox")).status() === 401, "tanpa sesi: 401");
  ok((await anon.request.post(BASE + "/api/inbox", { data: { text: "Pembayaran Rp 1.000 di X" }, headers: { origin: "https://evil.example" } })).status() === 403, "origin asing ditolak (CSRF)");
  await browser.close();
})();
