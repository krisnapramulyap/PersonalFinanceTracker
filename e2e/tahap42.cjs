// E2E Tahap 42: Gemini BYOK mode sesi: pengaturan AI, kunci hanya di sessionStorage, header hanya ke /api/ai/*, hapus & keluar.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const FAKE = "AIzaSyFAKEKEYFORTESTING0123456789abcd";
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/register");
  await p.fill("#name", "byok"); await p.fill("#email", `byok${Date.now()}@example.com`); await p.fill("#password", "rahasia123");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard");
  await p.waitForSelector('[data-testid="tour"]', { timeout: 15000 });
  await p.keyboard.press("Escape");
  await p.waitForSelector('[data-testid="tour"]', { state: "detached" });

  // server: tanpa header -> AI belum aktif; dengan header berformat benar -> dikenali (bukan 501) dan kunci tidak pernah dipantulkan
  const noKey = await p.request.post(BASE + "/api/ai/ask", { data: { question: "pengeluaran bulan ini" }, headers: H });
  const withKey = await p.request.post(BASE + "/api/ai/ask", { data: { question: "pengeluaran bulan ini" }, headers: { ...H, "x-ai-key": FAKE } });
  const hasServerKey = noKey.status() !== 501; // tanpa kunci pengguna: 501 (tidak ada kunci developer bersama)
  ok(hasServerKey || (noKey.status() === 501 && withKey.status() !== 501), "header x-ai-key dikenali server (tidak lagi 'AI belum aktif')");
  ok(!(await withKey.text()).includes(FAKE), "kunci tidak dipantulkan di respons");
  const badFmt = await p.request.post(BASE + "/api/ai/ask", { data: { question: "pengeluaran bulan ini" }, headers: { ...H, "x-ai-key": "pendek" } });
  ok(hasServerKey || badFmt.status() === 501, "kunci berformat salah diabaikan");

  // UI pengaturan
  await p.goto(BASE + "/pengaturan");
  await p.waitForSelector('[data-testid="settings-ai-link"]');
  await p.click('[data-testid="settings-ai-link"]');
  await p.waitForURL("**/pengaturan/ai");
  await p.waitForSelector('[data-testid="ai-status"]');
  ok(/Belum dikonfigurasi/.test(await p.locator('[data-testid="ai-status"]').innerText()), "status awal: belum dikonfigurasi");
  ok(/opsional/i.test(await p.locator("body").innerText()), "dinyatakan opsional");

  await p.route("**/api/ai/test", (r) => r.fulfill({ json: { status: "ok", models: ["gemini-2.5-flash", "gemini-2.5-pro"], selected: "gemini-2.5-flash" } }));
  ok((await p.locator("#ai-key").getAttribute("type")) === "password", "input kunci tersamarkan");
  await p.fill("#ai-key", FAKE);
  await p.click('[data-testid="ai-save"]');
  await p.waitForSelector('[data-testid="ai-masked"]', { timeout: 15000 });
  const masked = await p.locator('[data-testid="ai-masked"]').innerText();
  ok(masked.startsWith("AIza") && masked.endsWith("abcd") && !masked.includes("FAKEKEY"), "kunci ditampilkan tersamarkan");
  const store = await p.evaluate(() => ({ s: sessionStorage.getItem("sft-ai-key"), l: JSON.stringify(localStorage) }));
  ok(store.s === FAKE, "kunci ada di sessionStorage");
  ok(!store.l.includes("AIza"), "kunci TIDAK ada di localStorage");

  // header hanya dilampirkan ke /api/ai/*
  let aiHeader = null, otherHeader = null;
  await p.route("**/api/ai/ask", async (r) => { aiHeader = r.request().headers()["x-ai-key"]; await r.fulfill({ json: { answer: "Jawaban uji" } }); });
  p.on("request", (rq) => { if (/\/api\/(insights|net-worth|ref)/.test(rq.url()) && rq.headers()["x-ai-key"]) otherHeader = rq.url(); });
  await p.goto(BASE + "/asisten");
  await p.waitForSelector("h1");
  const input = p.locator("input[maxlength=\"500\"]").first();
  await input.fill("Berapa pengeluaran bulan ini?");
  await input.press("Enter");
  await p.waitForFunction(() => /Jawaban uji/.test(document.body.innerText), null, { timeout: 15000 });
  ok(aiHeader === FAKE, "header x-ai-key dikirim ke /api/ai/ask");
  ok(otherHeader === null, "header tidak dikirim ke endpoint lain");

  // hapus kunci
  await p.goto(BASE + "/pengaturan/ai");
  await p.click('[data-testid="ai-remove"]');
  await p.waitForFunction(() => sessionStorage.getItem("sft-ai-key") === null);
  ok(true, "kunci dihapus dari sesi");

  // keluar menghapus kunci
  await p.evaluate((k) => sessionStorage.setItem("sft-ai-key", k), FAKE);
  await p.goto(BASE + "/dashboard");
  await p.waitForSelector('[data-testid="net-worth"]', { timeout: 15000 });
  await p.locator('button[aria-label="Keluar"]:visible').first().click();
  await p.waitForURL("**/login");
  ok((await p.evaluate(() => sessionStorage.getItem("sft-ai-key"))) === null, "keluar menghapus kunci");
  ok(errors.length === 0, "tanpa galat halaman " + errors.join("|"));
  await browser.close();
})().catch((e) => { console.error("Error browser: [", e.message); process.exit(1); });
