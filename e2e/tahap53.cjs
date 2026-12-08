// E2E Tahap 53: aksesibilitas & tata letak — axe (WCAG A/AA, hanya serious/critical) dan tanpa gulir horizontal, mode terang & gelap, ponsel.
const { chromium } = require("playwright");
const axeSrc = require("fs").readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const PAGES = ["dashboard", "transaksi", "rekening", "investasi", "anggaran", "laporan", "pengaturan", "pengaturan/ai", "pengaturan/perangkat", "pengaturan/pelacakan", "asisten", "utang-piutang", "tabungan", "tagihan", "kotak-masuk", "pengaturan/kategori", "langganan", "impor", "notifikasi", "panduan"];

(async () => {
  const browser = await chromium.launch();
  for (const scheme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
    const p = await ctx.newPage();
    await p.goto(BASE + "/register");
    await p.fill("#name", "a11y"); await p.fill("#email", `ax${Date.now()}${scheme}@example.com`); await p.fill("#password", "rahasia123");
    await p.click("button[type=submit]"); await p.waitForURL("**/dashboard");
    await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 }); await p.keyboard.press("Escape");
    await p.waitForSelector('[data-testid="tour"]', { state: "detached" });
    const acc = await (await ctx.request.post(BASE + "/api/accounts", { data: { name: "BCA", type: "bank", initial_balance: 1000000 }, headers: H })).json();
    await ctx.request.post(BASE + "/api/accounts", { data: { name: "Bibit", type: "investment", initial_balance: 0 }, headers: H });
    const ref = await (await ctx.request.get(BASE + "/api/ref")).json();
    await ctx.request.post(BASE + "/api/entries", { data: { client_ref: crypto.randomUUID(), kind: "expense", amount: 50000, account_id: acc.id, category_id: ref.categories.find((c) => c.kind === "expense").id, occurred_at: new Date().toISOString(), source: "manual", description: "Makan" }, headers: H });
    const cc = await (await ctx.request.post(BASE + "/api/accounts", { data: { name: "Kartu", type: "credit", initial_balance: 0 }, headers: H })).json();
    await ctx.request.post(BASE + "/api/inbox", { data: { text: "Pembayaran Rp 75.000 di Kopi Kenangan menggunakan kartu debit BCA. Ref 123456789" }, headers: H });
    const pages = [...PAGES, `rekening/${acc.id}`, `rekening/${cc.id}`];
    const bad = [];
    for (const pg of pages) {
      await p.goto(BASE + "/" + pg); await p.waitForTimeout(800); await p.keyboard.press("Escape");
      if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) bad.push(`${pg}: gulir horizontal`);
      await p.evaluate(axeSrc);
      const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"], resultTypes: ["violations"] })).violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} ${x.nodes[0].target.join(" ").slice(0, 60)}`));
      for (const x of v) bad.push(`${pg}: ${x}`);
    }
    ok(bad.length === 0, `${scheme}: ${pages.length} halaman tanpa pelanggaran serius/kritis` + (bad.length ? " -> " + bad.join(" | ") : ""));
    await ctx.close();
  }
  await browser.close();
})();
