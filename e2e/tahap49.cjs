// E2E Tahap 49: kunci Gemini tersimpan terenkripsi di server (opsional) — status tanpa kunci, isolasi pengguna, hapus, UI.
// Butuh server dijalankan dengan AI_KEY_VAULT_SECRET (>= 32 karakter) dan tanpa GEMINI_API_KEY.
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
const H = { origin: BASE };
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const KEY = "AIzaSyE2eExampleKey_0123456789abcd";

async function signup(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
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
  const a = await signup(browser, "kuncia");
  const b = await signup(browser, "kuncib");
  const put = (p, data) => p.request.put(BASE + "/api/ai/key", { data, headers: H });

  let st = await (await a.request.get(BASE + "/api/ai/key")).json();
  ok(st.available === true && st.stored === false, "awal: brankas aktif, belum ada kunci");
  const parse0 = await a.request.post(BASE + "/api/ai/parse", { data: { text: "makan 20rb" }, headers: H });
  ok(parse0.status() === 501, "tanpa kunci apa pun: AI nonaktif (501), aplikasi tetap jalan");

  ok((await put(a, { key: "pendek" })).status() === 400, "format kunci tidak valid ditolak");
  const r = await put(a, { key: KEY, model: "gemini-2.5-flash" });
  const body = await r.text();
  ok(r.ok() && !body.includes(KEY), "simpan kunci OK dan respons tidak memuat kunci");
  st = await (await a.request.get(BASE + "/api/ai/key")).json();
  ok(st.stored && st.hint === KEY.slice(-4) && st.model === "gemini-2.5-flash" && !JSON.stringify(st).includes(KEY), "status hanya memuat 4 karakter terakhir");

  const bst = await (await b.request.get(BASE + "/api/ai/key")).json();
  ok(bst.stored === false, "pengguna lain tidak melihat kunci A");
  const parseB = await b.request.post(BASE + "/api/ai/parse", { data: { text: "makan 20rb" }, headers: H });
  ok(parseB.status() === 501, "pengguna lain tetap tanpa AI");
  const parseA = await a.request.post(BASE + "/api/ai/parse", { data: { text: "makan 20rb" }, headers: H });
  ok(parseA.status() !== 501, "pengguna A: AI aktif memakai kunci tersimpan (bukan 501)");

  const bk = await a.request.get(BASE + "/api/backup");
  ok(!(await bk.text()).includes(KEY), "kunci tidak ikut backup");

  await a.goto(BASE + "/pengaturan/ai");
  await a.waitForSelector('[data-testid="ai-remember"]');
  await a.waitForSelector('[data-testid="ai-server-stored"]');
  ok(true, "UI: opsi 'ingat di server' dan status tersimpan tampil");
  ok(await a.isChecked('[data-testid="ai-remember"]'), "UI: 'ingat di server' tercentang bawaan agar kunci tidak hilang");
  await a.goto(BASE + "/asisten");
  await a.waitForSelector('[data-testid="ai-tools-used"], textarea, input', { timeout: 10000 }).catch(() => {});

  ok((await a.request.delete(BASE + "/api/ai/key", { headers: H })).ok(), "hapus kunci");
  st = await (await a.request.get(BASE + "/api/ai/key")).json();
  ok(st.stored === false, "setelah hapus: tidak tersimpan");
  ok((await a.request.post(BASE + "/api/ai/parse", { data: { text: "makan 20rb" }, headers: H })).status() === 501, "setelah hapus: AI nonaktif lagi");
  await a.goto(BASE + "/asisten");
  await a.waitForSelector('[data-testid="ai-off-link"]', { timeout: 10000 });
  ok((await a.getAttribute('[data-testid="ai-off-link"]', "href")) === "/pengaturan/ai", "Asisten tanpa kunci: tautan ke Pengaturan → AI (bukan 'isi GEMINI_API_KEY')");
  await browser.close();
})();
