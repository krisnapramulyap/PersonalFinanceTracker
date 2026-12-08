// E2E Tahap 69: tombol bantu nominal (0 / 00 / 000 / hapus) di form transaksi dan AmountField; keyboard tetap terbuka (fokus tidak pindah).
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/register");
  await p.fill("#name", "zk"); await p.fill("#email", `zk${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
  await p.request.fetch(BASE + "/api/accounts", { method: "POST", data: { name: "BCA", type: "bank", initial_balance: 1000 }, headers: { origin: BASE } });

  await p.goto(BASE + "/dashboard");
  await p.click('button[aria-label="Catat transaksi"]');
  await p.click("text=Ketik transaksi");
  const amt = () => p.inputValue("#amount");
  ok(await p.locator('[data-testid="zero-keys"]').count() === 1, "tombol bantu tampil di form transaksi");
  await p.click('[data-testid="zero-000"]');
  ok((await amt()) === "", "tanpa angka: tombol nol tidak membuat nominal");
  await p.fill("#amount", "25");
  await p.click('[data-testid="zero-000"]');
  ok((await amt()).replace(/\D/g, "") === "25000", `25 + 000 = 25.000 (${await amt()})`);
  await p.click('[data-testid="zero-00"]');
  ok((await amt()).replace(/\D/g, "") === "2500000", "+ 00 = 2.500.000");
  await p.click('[data-testid="zero-0"]');
  ok((await amt()).replace(/\D/g, "") === "25000000", "+ 0 = 25.000.000");
  await p.click('[data-testid="zero-⌫"]');
  ok((await amt()).replace(/\D/g, "") === "2500000", "hapus angka terakhir");
  ok(await p.evaluate(() => document.activeElement?.id === "amount"), "fokus tetap di kolom nominal (keyboard HP tetap terbuka)");
  for (let i = 0; i < 6; i++) await p.click('[data-testid="zero-000"]');
  ok(Number((await amt()).replace(/\D/g, "")) <= 999_999_999_999, "nominal dibatasi 999.999.999.999");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
