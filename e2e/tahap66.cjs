// E2E Tahap 66: aturan transaksi: CRUD, saran pada draf Kotak masuk (tidak menyimpan/mengubah transaksi), isolasi antar pengguna, UI.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const MAIL = "Pembayaran sebesar Rp 75.000 di Kopi Kenangan menggunakan kartu debit BCA. Ref 777888999";

async function signup(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", name); await p.fill("#email", `${name}${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  return p;
}

(async () => {
  const browser = await chromium.launch();
  const p = await signup(browser, "rl");
  const send = (m, url, data) => p.request.fetch(BASE + url, { method: m, data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await send("POST", "/api/accounts", { name: "BCA", type: "bank", initial_balance: 500000 })).json();
  const cats = (await get("/api/ref")).categories;
  const cat = cats.find((c) => c.kind === "expense");
  const balanceBefore = JSON.stringify(await get("/api/net-worth"));

  ok((await send("POST", "/api/rules", { name: "kosong", set_note: "x" })).status() === 400, "tanpa syarat ditolak");
  ok((await send("POST", "/api/rules", { name: "kosong", match_text: "kopi" })).status() === 400, "tanpa hasil ditolak");
  ok((await send("POST", "/api/rules", { name: "x", min_amount: 10, max_amount: 5, set_note: "n" })).status() === 400, "min > max ditolak");

  const r1 = await (await send("POST", "/api/rules", { name: "Kopi", priority: 10, match_text: "KOPI", match_kind: "expense", set_category_id: cat.id, set_account_id: acc.id })).json();
  const r2 = await (await send("POST", "/api/rules", { name: "Besar", priority: 20, min_amount: 50000, set_note: "Jajan besar" })).json();
  ok(r1.id && r2.id, "dua aturan dibuat");

  const t = await (await send("POST", "/api/rules/test", { kind: "expense", amount: 75000, merchant: "kopi kenangan" })).json();
  ok(t.suggestion.category_id === cat.id && t.suggestion.account_id === acc.id && t.suggestion.note === "Jajan besar" && t.suggestion.rule_names.join() === "Kopi,Besar", "uji aturan: kategori+rekening dari prioritas 10, catatan dari 20");
  ok((await (await send("POST", "/api/rules/test", { kind: "income", amount: 10, merchant: "gaji" })).json()).suggestion === null, "tidak cocok → null");

  const m = await (await send("POST", "/api/inbox", { text: MAIL })).json();
  const inbox = await get("/api/inbox");
  const item = inbox.items.find((i) => i.id === m.id);
  ok(item && item.status === "pending" && item.suggestion && item.suggestion.category_id === cat.id, "draf kotak masuk mendapat saran dari aturan");
  ok(JSON.stringify(await get("/api/net-worth")) === balanceBefore && (await get("/api/transactions?limit=5")).total === 0, "saran tidak membuat transaksi dan tidak mengubah saldo");

  await send("PUT", `/api/rules/${r1.id}`, { name: "Kopi", priority: 10, is_active: false, match_text: "kopi", set_category_id: cat.id });
  const after = (await get("/api/inbox")).items.find((i) => i.id === m.id);
  ok(after.suggestion && !after.suggestion.rule_names.includes("Kopi") && after.suggestion.note === "Jajan besar", "aturan nonaktif tidak dipakai");
  await send("PUT", `/api/rules/${r1.id}`, { name: "Kopi", priority: 10, is_active: true, match_text: "kopi", set_category_id: cat.id });

  // UI: kotak masuk menampilkan saran
  await p.goto(BASE + "/kotak-masuk");
  await p.waitForSelector('[data-testid="inbox-suggestion"]', { timeout: 15000 });
  ok(true, "UI kotak masuk menampilkan saran aturan");

  // hapus (juga agar aturan "Besar" tidak mengambil bidang catatan pada uji UI)
  await send("DELETE", `/api/rules/${r2.id}`);
  ok((await get("/api/rules")).rules.length === 1, "hapus aturan");

  // UI: halaman aturan
  await p.goto(BASE + "/pengaturan/aturan");
  await p.waitForSelector('[data-testid="rule-list"]');
  await p.click('[data-testid="rule-add"]');
  await p.fill("#rl-name", "Dari UI"); await p.fill("#rl-text", "gojek"); await p.fill("#rl-note", "Transport");
  await p.click('[data-testid="rule-save"]');
  await p.waitForFunction(() => document.body.innerText.includes("Dari UI"), null, { timeout: 10000 });
  ok(true, "UI: aturan baru dibuat");
  await p.fill("#rt-m", "GOJEK ride"); await p.click('[data-testid="rule-test"]');
  await p.waitForFunction(() => document.querySelector('[data-testid="rule-test-result"]')?.textContent.includes("Dari UI"), null, { timeout: 10000 });
  ok(true, "UI: uji aturan menemukan aturan baru");

  // isolasi
  const p2 = await signup(browser, "rl2");
  const other = await (await p2.request.get(BASE + "/api/rules")).json();
  ok(other.rules.length === 0, "pengguna lain tidak melihat aturan");
  ok((await p2.request.fetch(BASE + `/api/rules/${r1.id}`, { method: "DELETE", headers: H })).ok() && (await get("/api/rules")).rules.some((r) => r.id === r1.id), "pengguna lain tidak dapat menghapus aturan orang lain");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
