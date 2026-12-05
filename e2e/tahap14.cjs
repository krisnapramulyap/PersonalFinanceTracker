// E2E Tahap 14: Gemini memakai kunci MILIK PENGGUNA (BYOK), bukan kunci developer.
// Server harus dijalankan dengan GEMINI_BASE_URL=http://127.0.0.1:4020 (server Gemini tiruan dijalankan di sini).
const http = require("http");
const { chromium, devices } = require("playwright");
const BASE = "http://localhost:3000";
const FAKE_PORT = 4020;
const GOOD = "AIza" + "B".repeat(35);
const BAD = "AIza" + "X".repeat(35);
const email = `byok${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const seenKeys = [];

const fake = http.createServer((req, res) => {
  const key = req.headers["x-goog-api-key"];
  seenKeys.push(key);
  let raw = ""; req.on("data", (d) => (raw += d));
  req.on("end", () => {
    const send = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (key !== GOOD) return send(403, { error: { message: "API key not valid" } });
    if (req.method === "GET") return send(200, { models: [] });
    const body = JSON.parse(raw || "{}");
    const parts = body.contents?.[0]?.parts ?? [];
    const text = parts.map((p) => p.text ?? "").join(" ");
    const json = body.generationConfig?.responseMimeType === "application/json";
    let out;
    if (/Baca foto struk/.test(text)) out = JSON.stringify({ merchant: "Toko Tiruan", total: 12345, paymentMethod: "cash", items: [] });
    else if (/Transcribe/.test(text)) out = JSON.stringify({ text: "beli kopi dua puluh ribu" });
    else if (json) out = JSON.stringify({ transactions: [] });
    else out = "Jawaban tiruan dari Gemini.";
    send(200, { candidates: [{ content: { parts: [{ text: out }] } }] });
  });
});

(async () => {
  await new Promise((r) => fake.listen(FAKE_PORT, "127.0.0.1", r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  const H = { origin: BASE };
  await page.goto(BASE + "/register");
  await page.fill("#name", "Byok"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  // 1. awal: belum ada kunci → semua rute AI menolak rapi
  let st = await (await page.request.get(BASE + "/api/ai/key")).json();
  ok(st.configured === false, "awal: belum ada kunci Gemini");
  ok((await page.request.post(BASE + "/api/ai/receipt", { data: { image: "AAAA" }, headers: H })).status() === 501, "tanpa kunci pengguna: receipt → 501 (tidak memakai kunci developer)");
  ok((await page.request.post(BASE + "/api/ai/ask", { data: { question: "halo" }, headers: H })).status() >= 400, "tanpa kunci pengguna: tanya asisten ditolak");

  // 2. kunci format salah / ditolak Google
  let r = await page.request.put(BASE + "/api/ai/key", { data: { key: "bukan-kunci" }, headers: H });
  ok(r.status() === 400, "format kunci salah → 400");
  r = await page.request.put(BASE + "/api/ai/key", { data: { key: BAD }, headers: H });
  ok(r.status() === 400, "kunci ditolak Google → 400 dan tidak disimpan");
  st = await (await page.request.get(BASE + "/api/ai/key")).json();
  ok(st.configured === false, "kunci ditolak tidak tersimpan");

  // 3. simpan lewat UI Pengaturan > Asisten AI
  await page.goto(BASE + "/pengaturan");
  await page.click('a[href="/pengaturan/ai"]');
  await page.waitForURL("**/pengaturan/ai");
  await page.fill('input[type=password]', GOOD);
  await page.click('button:has-text("Simpan")');
  await page.waitForSelector('[data-testid="ai-key-active"]');
  ok(true, "kunci valid tersimpan lewat UI; status aktif tampil");
  const html = await page.content();
  ok(!html.includes(GOOD), "kunci tidak pernah tampil lagi di halaman");
  st = await (await page.request.get(BASE + "/api/ai/key")).json();
  ok(st.configured === true && !JSON.stringify(st).includes(GOOD), "API status tidak mengembalikan kunci");

  // 4. rute AI memakai kunci PENGGUNA
  r = await page.request.post(BASE + "/api/ai/ask", { data: { question: "berapa pengeluaran saya?" }, headers: H });
  ok(r.ok() && JSON.stringify(await r.json()).includes("Jawaban tiruan"), "tanya asisten memakai kunci pengguna");
  r = await page.request.post(BASE + "/api/ai/receipt", { data: { image: "AAAA", categories: [] }, headers: H });
  const rj = await r.json().catch(() => ({}));
  ok(r.ok() && rj.total === 12345, "foto struk via Gemini memakai kunci pengguna");
  r = await page.request.post(BASE + "/api/ai/transcribe", { data: { audio: "AAAA", mime: "audio/webm" }, headers: H });
  const tj = await r.json().catch(() => ({}));
  ok(r.ok() && /kopi/.test(tj.text ?? ""), "transkripsi suara via Gemini memakai kunci pengguna");
  ok(seenKeys.length > 0 && seenKeys.every((k) => k === GOOD || k === BAD), "setiap permintaan ke Google memakai kunci yang dimasukkan pengguna");

  // 5. pengguna lain tidak memakai kunci ini
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + "/register");
  await p2.fill("#name", "Lain"); await p2.fill("#email", `lain${Date.now()}@example.com`); await p2.fill("#password", "rahasia123");
  await p2.click("button[type=submit]");
  await p2.waitForURL("**/dashboard");
  ok((await p2.request.post(BASE + "/api/ai/receipt", { data: { image: "AAAA" }, headers: H })).status() === 501, "pengguna lain tidak ikut memakai kunci ini");

  // 6. hapus kunci
  r = await page.request.delete(BASE + "/api/ai/key", { headers: H });
  ok(r.ok(), "hapus kunci");
  ok((await page.request.post(BASE + "/api/ai/receipt", { data: { image: "AAAA" }, headers: H })).status() === 501, "setelah dihapus: AI nonaktif lagi");

  ok(errors.length === 0, "tanpa error browser " + errors.join("|"));
  await browser.close(); fake.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
