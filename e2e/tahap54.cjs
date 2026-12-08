// E2E Tahap 54: kotak masuk transaksi (Phase 9) — tempel email bank → draf → tinjau → simpan; dedupe; abaikan; tidak ada transaksi sebelum konfirmasi.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "inbox"); await p.fill("#email", `ib${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });
  const get = async (url) => (await p.request.get(BASE + url)).json();

  const acc = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 1000000 })).json();
  const bal = async () => Number((await get("/api/net-worth")).net_worth);
  const mail = "Transaksi berhasil. Pembayaran sebesar Rp 75.000 di Kopi Kenangan menggunakan kartu debit BCA. Saldo Anda Rp 925.000. Ref 123456789";

  ok((await post("/api/inbox", { text: "halo" })).status() === 400, "teks terlalu pendek ditolak");
  ok((await post("/api/inbox", { text: "Terima kasih telah menghubungi kami, ini email tanpa angka transaksi." })).status() === 422, "tanpa nominal → 422");
  const r1 = await post("/api/inbox", { text: mail, sender: "noreply@bca.co.id" });
  const j1 = await r1.json();
  ok(r1.ok() && j1.duplicate === false, "email tempel jadi draf");
  const r2 = await (await post("/api/inbox", { text: mail, sender: "noreply@bca.co.id" })).json();
  ok(r2.duplicate === true && r2.id === j1.id, "tempel ulang tidak membuat draf ganda");
  const list = await get("/api/inbox");
  ok(list.pending === 1 && list.items[0].draft.amount === 75000 && list.items[0].draft.kind === "expense", "draf: pengeluaran 75.000");
  const base = await bal(); ok(base >= 1000000, "draf belum mengubah saldo");

  // UI: tinjau & simpan
  await p.goto(BASE + "/kotak-masuk");
  await p.waitForSelector('[data-testid="inbox-item"]');
  await p.getByRole("button", { name: "Tinjau & simpan" }).click();
  await p.getByRole("dialog").waitFor();
  const dlg = p.getByRole("dialog");
  const catSel = dlg.locator("select").filter({ has: p.locator("option", { hasText: "Pilih kategori" }) }).first();
  await catSel.waitFor();
  const v = await catSel.locator("option:not([value=''])").first().getAttribute("value");
  await catSel.selectOption(v);
  await dlg.getByRole("button", { name: /Simpan/ }).last().click();
  for (let i = 0; i < 30 && (await bal()) !== base - 75000; i++) await p.waitForTimeout(500);
  ok(await bal() === base - 75000, "setelah konfirmasi saldo turun 75.000");
  const tx = (await get("/api/transactions?limit=5")).rows.find((t) => Number(t.amount) === 75000);
  ok(tx && tx.source === "email", "transaksi bersumber 'email'");
  const l2 = await get("/api/inbox");
  ok(l2.pending === 0 && l2.items[0].status === "accepted", "item otomatis berstatus tersimpan");

  // abaikan
  const j3 = await (await post("/api/inbox", { text: "Dana masuk Rp 200.000 dari Budi ke rekening Anda. Ref 987654321", sender: "info@bank.co.id" })).json();
  ok((await p.request.patch(BASE + `/api/inbox/${j3.id}`, { data: { status: "dismissed" }, headers: H })).ok(), "abaikan draf");
  ok((await get("/api/inbox")).items.every((i) => i.id !== j3.id), "draf diabaikan hilang dari daftar");
  ok(await bal() === base - 75000, "abaikan tidak mengubah saldo");
  await browser.close();
})();
