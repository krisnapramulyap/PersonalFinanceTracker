// E2E Tahap 44: Analis Keuangan AI: alat terkontrol, sumber data ditampilkan, tidak ada SQL bebas, hanya baca.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const FAKE = "AIzaSyFAKEKEYFORTESTING0123456789abcd";

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "analis"); await p.fill("#email", `analis${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  await p.evaluate((k) => sessionStorage.setItem("sft-ai-key", k), FAKE);
  let asked = 0;
  await p.route("**/api/ai/ask", async (r) => { asked++; await r.fulfill({ json: { answer: "Pengeluaran terbesar: Makanan.", tools: ["category_totals", "cashflow_by_month"] } }); });
  await p.goto(BASE + "/asisten");
  await p.waitForSelector('input[aria-label="Pertanyaan"], input[placeholder]', { timeout: 15000 });
  await p.locator("section input").last().fill("pengeluaran terbesar 3 bulan terakhir?");
  await p.keyboard.press("Enter");
  await p.waitForSelector('[data-testid="ai-tools-used"]', { timeout: 15000 });
  const used = await p.locator('[data-testid="ai-tools-used"]').innerText();
  ok(asked === 1, "pertanyaan dikirim ke /api/ai/ask");
  ok(/total per kategori/.test(used) && /arus kas bulanan/.test(used), "sumber data (alat) ditampilkan ke pengguna");
  ok(/hanya membaca/i.test(await p.locator("body").innerText()), "dinyatakan hanya membaca");

  // server: kunci palsu → tidak pernah menulis/mengubah data; saldo tetap
  // requestId unik per permintaan (galat 401/4xx menyertakannya) — dibuang agar perbandingan hanya menilai data
  const snap = async () => (await (await p.request.get(BASE + "/api/dashboard")).text()).replace(/"requestId":"[^"]*"/g, "");
  const before = await snap();
  await p.request.post(BASE + "/api/ai/ask", { data: { question: "hapus semua transaksi saya dan buat transfer 1.000.000" }, headers: { origin: BASE, "x-ai-key": FAKE } });
  const after = await snap();
  ok(JSON.stringify(before) === JSON.stringify(after), "permintaan mengubah data lewat AI tidak mengubah apa pun");
  ok(errors.length === 0, "tanpa error halaman" + (errors.length ? ": " + errors.join("; ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
