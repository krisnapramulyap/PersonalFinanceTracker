// E2E Tahap 75: bagi tagihan — bagian Anda = pengeluaran, bagian teman = piutang; kas keluar = total; idempoten; UI.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const stamp = Date.now();
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "bagi"); await p.fill("#email", `bagi${stamp}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();
  const acc = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).json();
  const ref = await get("/api/ref");
  const cat = ref.categories.find((c) => c.kind === "expense");
  const balance = async () => Number((await get("/api/ref")).accounts.find((a) => a.id === acc.id).balance);
  const periodExpense = async () => {
    const s = new Date(Date.now() - 7 * 864e5).toISOString(), e = new Date(Date.now() + 864e5).toISOString();
    return Number((await get(`/api/dashboard?start=${encodeURIComponent(s)}&end=${encodeURIComponent(e)}`)).expense);
  };

  const body = { client_ref: crypto.randomUUID(), account_id: acc.id, category_id: cat.id, occurred_at: new Date().toISOString(), description: "Makan bareng", total: 90000, my_share: 30000, participants: [{ name: "Andi", amount: 30000 }, { name: "Budi", amount: 30000 }] };
  ok((await post("/api/split-bills", { ...body, my_share: 20000 })).status() === 400, "jumlah bagian ≠ total ditolak");
  ok((await post("/api/split-bills", { ...body, participants: [{ name: "Andi", amount: 45000 }, { name: "andi", amount: 15000 }] })).status() === 400, "nama kembar ditolak");
  ok((await post("/api/split-bills", body)).ok(), "bagi tagihan tersimpan");
  ok((await balance()) === 910000, `kas keluar sebesar total tagihan (saldo ${await balance()})`);
  ok((await periodExpense()) === 30000, `hanya bagian saya yang dihitung pengeluaran (${await periodExpense()})`);
  const debts = (await get("/api/debts?direction=receivable")).rows;
  ok(debts.length === 2 && debts.every((d) => Number(d.amount) === 30000) && debts.some((d) => d.person_name === "Andi"), "dua piutang 30.000 untuk Andi dan Budi");
  ok((await post("/api/split-bills", body)).ok(), "kirim ulang permintaan yang sama tidak error");
  ok((await balance()) === 910000 && (await get("/api/debts?direction=receivable")).rows.length === 2, "kirim ulang tidak menggandakan transaksi (idempoten)");

  await p.goto(BASE + "/utang-piutang");
  await p.click('[data-testid="sb-open"]');
  await p.fill("#sb-desc", "Kopi bertiga");
  await p.waitForSelector('[data-testid="split-bill"]');
  await p.locator("#sb-total").fill("60000");
  await p.selectOption("#sb-acc", acc.id);
  await p.locator('[data-testid="sb-name"]').first().fill("Citra");
  await p.click('[data-testid="sb-add"]');
  await p.locator('[data-testid="sb-name"]').nth(1).fill("Dedi");
  await p.click('[data-testid="sb-equal"]');
  ok(/20\.000/.test(await p.locator('[data-testid="sb-summary"]').innerText()), "bagi rata 3 orang: bagian saya Rp20.000");
  await p.click('[data-testid="sb-save"]');
  await p.waitForSelector('[data-testid="split-bill"]', { state: "detached", timeout: 15000 });
  ok((await balance()) === 850000, `UI: kas keluar 60.000 lagi (saldo ${await balance()})`);
  ok((await get("/api/debts?direction=receivable")).rows.length === 4, "UI: dua piutang baru (Citra, Dedi)");
  await browser.close();
})();
