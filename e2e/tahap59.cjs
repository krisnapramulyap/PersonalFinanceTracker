// E2E Tahap 59: halaman Kartu Kredit — ringkasan limit/terpakai/jatuh tempo; hanya informasi (saldo tidak berubah).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "kartu"); await p.fill("#email", `kk${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  const post = (url, data) => p.request.post(BASE + url, { data, headers: H });

  await p.goto(BASE + "/kartu-kredit");
  await p.waitForSelector("text=Belum ada kartu kredit");
  ok(true, "kosong: ajakan menambah kartu");

  const bca = await (await post("/api/accounts", { name: "BCA", type: "bank", initial_balance: 2000000 })).json();
  const card = await (await post("/api/accounts", { name: "Visa Platinum", type: "credit", initial_balance: 0 })).json();
  const ref = await (await p.request.get(BASE + "/api/ref")).json();
  const cat = ref.categories.find((c) => c.kind === "expense");
  await post("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount: 300000, account_id: card.id, category_id: cat.id, occurred_at: new Date().toISOString(), source: "manual", description: "Belanja kartu" });
  const day = (new Date().getDate() % 27) + 1;
  const put = await p.request.put(BASE + `/api/accounts/${card.id}/card`, { data: { credit_limit: 1000000, statement_day: day, due_day: day, status: "active" }, headers: H });
  ok(put.ok(), "data kartu disimpan");

  await p.goto(BASE + "/kartu-kredit");
  await p.waitForSelector('[data-testid="cards-list"]');
  const txt = (await p.locator("main").innerText()).replace(/\s+/g, " ");
  ok(txt.includes("Visa Platinum") && !txt.includes("BCA"), "hanya kartu kredit yang tampil");
  ok(/30%/.test(txt), "pemakaian limit 30% (300.000 dari 1.000.000)");
  ok(/Sisa limit/.test(txt) && /700\.000/.test(txt), "sisa limit 700.000");
  ok((await p.locator('[data-testid="cards-total"]').innerText()).includes("300.000"), "total terpakai 300.000");
  ok(/Jatuh tempo/.test(txt), "jatuh tempo berikutnya tampil");
  const bal = Number((await (await p.request.get(BASE + "/api/ref")).json()).accounts.find((a) => a.id === bca.id).balance);
  ok(bal === 2000000, "melihat halaman tidak mengubah saldo");
  await p.getByRole("link", { name: /Visa Platinum/ }).click();
  await p.waitForURL("**/rekening/**");
  ok(true, "tautan ke detail rekening kartu");
  await browser.close();
})();
