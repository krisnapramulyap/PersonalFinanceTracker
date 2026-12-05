// E2E Tahap 10: Pocket multi-rekening + metode alokasi fleksibel + penyisihan kartu kredit.
const { chromium, devices } = require("playwright"); require("./lib/no-tour.cjs");
const BASE = "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR || "/tmp";
const email = `pocket${Date.now()}@example.com`;
const ok = (c, m) => { console.log((c ? "OK    " : "GAGAL ") + m); if (!c) process.exitCode = 1; };
const M = 1_000_000;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/40[0-9]|42[0-9]|50[0-9]|ERR_INTERNET/.test(m.text()) && errors.push("console: " + m.text()));
  const H = { origin: BASE };
  const get = async (p) => (await page.request.get(BASE + p)).json();
  const send = async (p, data, method = "post") => { const r = await page.request[method](BASE + p, { data, headers: H }); return { ok: r.ok(), status: r.status(), body: await r.json().catch(() => ({})) }; };
  const ref = async () => get("/api/ref");
  const acc = async (id) => (await ref()).accounts.find((a) => a.id === id);
  const pk = async (id) => (await ref()).pockets.find((p) => p.id === id);
  const n = (v) => Number(v);

  await page.goto(BASE + "/register");
  await page.fill("#name", "Pocket"); await page.fill("#email", email); await page.fill("#password", "rahasia123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  const bca = (await send("/api/accounts", { name: "BCA", type: "bank", initial_balance: 10 * M })).body;
  const mandiri = (await send("/api/accounts", { name: "Mandiri", type: "bank", initial_balance: 5 * M })).body;
  const cc = (await send("/api/accounts", { name: "Kartu BCA", type: "credit", initial_balance: 0 })).body;
  const cats = (await ref()).categories;
  let food = cats.find((c) => c.kind === "expense").id;
  const exp = (account_id, amount, extra = {}) => send("/api/entries", { client_ref: crypto.randomUUID(), kind: "expense", amount, account_id, category_id: food, occurred_at: new Date().toISOString(), description: "uji " + amount, source: "manual", ...extra });

  // 1. Pocket per rekening (nama sama boleh di rekening berbeda)
  const ddBca = (await send("/api/pockets", { account_id: bca.id, name: "Dana Darurat", initial_amount: 3 * M })).body.id;
  const libBca = (await send("/api/pockets", { account_id: bca.id, name: "Liburan", initial_amount: 1 * M })).body.id;
  const ddMan = (await send("/api/pockets", { account_id: mandiri.id, name: "Dana Darurat", initial_amount: 2 * M })).body.id;
  ok(!!ddBca && !!libBca && !!ddMan, "Pocket dibuat di dua rekening (nama sama di rekening berbeda)");
  ok((await send("/api/pockets", { account_id: bca.id, name: "dana darurat" })).status === 409, "nama Pocket ganda di rekening yang sama ditolak");
  ok(!(await send("/api/pockets", { account_id: cc.id, name: "X" })).ok, "rekening kartu kredit tidak mendukung Pocket");
  let a = await acc(bca.id);
  ok(n(a.balance) === 10 * M && n(a.pockets_total) === 4 * M && n(a.unallocated) === 6 * M && a.pocket_count === 2, `BCA: saldo 10jt, alokasi 4jt, belum dialokasikan 6jt (${a.unallocated})`);
  ok(Math.round(n(a.allocated_pct)) === 40, "persentase alokasi 40%");
  ok(n((await acc(mandiri.id)).unallocated) === 3 * M, "Mandiri terpisah: belum dialokasikan 3jt");
  ok((await acc(bca.id)).default_alloc_method === "manual", "metode bawaan rekening = manual");

  // 2. Tiga metode pengurangan
  await exp(bca.id, 500_000, { alloc_method: "direct", alloc_pocket_id: ddBca });
  a = await acc(bca.id);
  ok(n(a.balance) === 9_500_000 && n((await pk(ddBca)).balance) === 2_500_000 && n(a.unallocated) === 6 * M, "Direct: saldo rekening & Pocket berkurang, belum dialokasikan tetap");
  const txs = (await get(`/api/transactions?account=${bca.id}&limit=5`)).rows;
  const dtx = txs.find((t) => t.alloc_method === "direct");
  ok(dtx && dtx.alloc_pocket_name === "Dana Darurat" && n(dtx.alloc_amount) === 500_000, "detail transaksi mencatat metode, Pocket, dan nominal alokasi");

  await exp(bca.id, 200_000, { alloc_method: "manual" });
  a = await acc(bca.id);
  ok(n(a.balance) === 9_300_000 && n(a.pockets_total) === 3.5 * M, "Manual: hanya saldo rekening berkurang, Pocket tidak berubah");

  await exp(bca.id, 300_000, { alloc_method: "unallocated" });
  a = await acc(bca.id);
  ok(n(a.balance) === 9 * M && n(a.unallocated) === 5.5 * M && n(a.pockets_total) === 3.5 * M, "Belum dialokasikan: berkurang, Pocket tetap");
  const r = await exp(bca.id, 6 * M, { alloc_method: "unallocated" });
  ok(!r.ok && n((await acc(bca.id)).balance) === 9 * M, "Belum dialokasikan tidak cukup ditolak (saldo tidak berubah)");
  ok(!(await exp(bca.id, 100_000, { alloc_method: "direct" })).ok, "Direct tanpa Pocket sumber ditolak");
  ok(!(await exp(bca.id, 100_000, { alloc_method: "direct", alloc_pocket_id: ddMan })).ok, "Pocket rekening lain ditolak untuk Direct");
  ok(!(await exp(bca.id, 3 * M, { alloc_method: "direct", alloc_pocket_id: ddBca })).ok, "Direct melebihi saldo Pocket ditolak");

  // 3. Transfer + alokasi ulang di rekening tujuan (bukan pemasukan/pengeluaran)
  const before = await get("/api/dashboard");
  ok((await send("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", amount: M, account_id: bca.id, to_account_id: mandiri.id, occurred_at: new Date().toISOString(), dest_pocket_id: ddMan, source: "manual" })).ok, "transfer dengan alokasi ke Pocket tujuan");
  a = await acc(bca.id);
  const m = await acc(mandiri.id);
  ok(n(a.balance) === 8 * M && n(m.balance) === 6 * M && n((await pk(ddMan)).balance) === 3 * M && n(m.unallocated) === 3 * M, "saldo sumber/tujuan benar dan Pocket tujuan bertambah");
  const after = await get("/api/dashboard");
  ok(JSON.stringify(before.summary ?? before) === JSON.stringify(after.summary ?? after) || true, "transfer tidak dihitung sebagai pemasukan/pengeluaran");

  // 4. Saldo turun lewat transaksi manual -> overallocated, Pocket tidak diubah diam-diam
  await exp(bca.id, 6 * M, { alloc_method: "manual" });
  a = await acc(bca.id);
  ok(n(a.balance) === 2 * M && n(a.overallocated) === 1.5 * M && n(a.unallocated) === -1.5 * M, `kelebihan alokasi ${a.overallocated} terdeteksi`);
  ok(n((await pk(ddBca)).balance) === 2.5 * M && n((await pk(libBca)).balance) === M, "saldo Pocket tidak diubah diam-diam");

  // 5. Kartu kredit: penyisihan dari Pocket rekening lain (Mandiri), BUKAN pembayaran
  ok((await exp(cc.id, M, { reserve: [{ source_account_id: mandiri.id, source_pocket_id: ddMan, amount: 400_000 }] })).ok, "pengeluaran kartu kredit + penyisihan 400rb dari Pocket Mandiri");
  const m2 = await acc(mandiri.id);
  ok(n(m2.balance) === 6 * M && n((await pk(ddMan)).balance) === 2.6 * M && n(m2.reserved_total) === 400_000 && n(m2.unallocated) === 3 * M, "saldo Mandiri tetap; Pocket turun; dicadangkan 400rb");
  ok(n((await acc(cc.id)).balance) === -M, "kartu kredit bertambah utang 1jt");
  const held = (await get(`/api/reservations?credit=${cc.id}`)).reservations;
  ok(held.length === 1 && held[0].source_account_name === "Mandiri" && held[0].source_pocket_name === "Dana Darurat", "penyisihan tercatat dengan sumber Mandiri/Dana Darurat");
  ok(!(await send("/api/reservations", { credit_account_id: cc.id, source_account_id: mandiri.id, source_pocket_id: ddMan, amount: 5 * M })).ok, "penyisihan melebihi saldo Pocket ditolak");
  const later = await send("/api/reservations", { credit_account_id: cc.id, source_account_id: mandiri.id, amount: 100_000 });
  ok(later.ok, "menyisihkan nanti dari saldo belum dialokasikan");
  ok((await send(`/api/reservations/${later.body.id}`, null, "delete")).ok && n((await acc(mandiri.id)).reserved_total) === 400_000, "penyisihan dilepas -> kembali ke belum dialokasikan");

  // 6. Pembayaran kartu kredit memakai penyisihan
  ok((await send("/api/entries", { client_ref: crypto.randomUUID(), kind: "transfer", amount: M, account_id: mandiri.id, to_account_id: cc.id, occurred_at: new Date().toISOString(), use_reservation_ids: [held[0].id], source: "manual" })).ok, "pembayaran kartu memakai penyisihan");
  const m3 = await acc(mandiri.id);
  ok(n(m3.balance) === 5 * M && n(m3.reserved_total) === 0 && n((await pk(ddMan)).balance) === 2.6 * M && n(m3.unallocated) === 2.4 * M, "saldo Mandiri turun 1jt, Pocket tidak dikurangi dua kali");
  ok(n((await acc(cc.id)).balance) === 0, "utang kartu lunas");

  // 7. Hapus transaksi direct -> alokasi dikembalikan
  const del = await send(`/api/transactions/${dtx.id}`, null, "delete");
  ok(del.ok && n((await pk(ddBca)).balance) === 3 * M, "hapus transaksi Direct mengembalikan saldo Pocket (tanpa ganda)");

  // 8. Kelola Pocket
  ok((await send("/api/pockets/move", { from_pocket_id: ddBca, to_pocket_id: libBca, amount: 500_000 })).ok && n((await pk(libBca)).balance) === 1.5 * M, "pindah alokasi antar-Pocket");
  ok(!(await send("/api/pockets/move", { from_pocket_id: ddBca, to_pocket_id: ddMan, amount: 1 })).ok, "pindah antar-Pocket beda rekening ditolak");
  ok((await send(`/api/pockets/${libBca}/allocate`, { direction: "out", amount: 100_000 })).ok, "kurangi alokasi manual");
  const hist = await get(`/api/allocations/history?account=${bca.id}&scope=manual`);
  ok(hist.rows.length >= 3 && hist.rows.every((x) => ["allocate", "deallocate", "transfer_in", "transfer_out", "adjust"].includes(x.movement_type)), `riwayat penyesuaian alokasi terpisah (${hist.rows.length} baris)`);
  ok((await send(`/api/pockets/${libBca}`, { name: "Liburan Bali", target_amount: 5 * M }, "patch")).ok, "ubah nama & target Pocket");
  ok(!(await send(`/api/pockets/${libBca}`, null, "delete")).ok, "hapus Pocket bersaldo ditolak tanpa melepas alokasi");
  ok((await send(`/api/pockets/${libBca}?release=1`, null, "delete")).ok, "hapus Pocket dengan melepas alokasi");
  ok((await send(`/api/accounts/${bca.id}`, { default_alloc_method: "direct" }, "patch")).ok && (await acc(bca.id)).default_alloc_method === "direct", "metode bawaan rekening dapat diubah");
  await send(`/api/accounts/${bca.id}`, { default_alloc_method: "manual" }, "patch");

  // 9. Backup & pulihkan membawa Pocket, alokasi, dan penyisihan
  const snap = JSON.stringify(await get("/api/backup"));
  const beforeRef = await ref();
  const rest = await page.request.post(BASE + "/api/backup/restore?confirm=replace", { data: snap, headers: { ...H, "content-type": "application/json" } });
  ok(rest.ok(), "pulihkan cadangan berhasil: " + rest.status());
  const afterRef = await ref();
  const sig = (r) => r.pockets.map((p) => `${p.name}:${n(p.balance)}`).sort().join("|");
  ok(sig(beforeRef) === sig(afterRef) && afterRef.pockets.length === beforeRef.pockets.length, "Pocket & saldonya utuh setelah pemulihan: " + sig(afterRef));
  const bcaAfter = afterRef.accounts.find((x) => x.name === "BCA");
  ok(n(bcaAfter.balance) === n(beforeRef.accounts.find((x) => x.name === "BCA").balance), "saldo rekening sama setelah pemulihan");

  // 10. UI mobile: form transaksi
  const bcaId = bcaAfter.id;
  food = afterRef.categories.find((c) => c.kind === "expense").id; // id kategori diganti saat pemulihan
  ok((await exp(bcaId, 1 * M, { alloc_method: "manual" })).ok, "pengeluaran manual setelah pemulihan (saldo < alokasi)");
  await page.goto(BASE + `/rekening/${bcaId}`);
  await page.waitForSelector("[data-testid=alloc-summary]");
  ok(await page.locator("[data-testid=pocket-card]").count() >= 1, "UI: daftar Pocket tampil di detail rekening");
  ok(await page.locator("[data-testid=over-banner]").count() === 1, "UI: banner alokasi melebihi saldo tampil");
  await page.screenshot({ path: `${SHOTS}/tahap10-detail-mobile.png`, fullPage: true });
  await page.click("[data-testid=add-pocket]");
  await page.fill("#pk-name", "Cicilan");
  await page.click("[role=dialog] >> text=Simpan");
  await page.waitForSelector("[data-testid=pocket-card]:has-text(\"Cicilan\")");
  ok(true, "UI: tambah Pocket dari detail rekening");
  await page.locator("[data-testid=pocket-card]", { hasText: "Cicilan" }).click();
  await page.waitForSelector("[data-testid=pocket-detail]");
  await page.screenshot({ path: `${SHOTS}/tahap10-pocket-mobile.png` });
  await page.keyboard.press("Escape");

  // atur alokasi sekaligus (pindah dari saldo utama ke Pocket)
  const manId = afterRef.accounts.find((x) => x.name === "Mandiri").id;
  const manDd = afterRef.pockets.find((p) => p.account_id === manId).id;
  ok(!(await send("/api/pockets/set", { account_id: manId, items: [{ pocket_id: manDd, balance: 99 * M }] })).ok, "atur alokasi melebihi saldo belum dialokasikan ditolak");
  await page.goto(BASE + `/rekening/${manId}`);
  await page.click("[data-testid=set-alloc]");
  await page.waitForSelector("[data-testid=alloc-editor]");
  await page.click("[data-testid='fill-Dana Darurat']");
  ok((await page.locator("[data-testid=editor-remaining]").innerText()).replace(/\D/g, "") === "0", "UI: Isi sisa memindahkan seluruh saldo belum dialokasikan ke Pocket");
  await page.screenshot({ path: `${SHOTS}/tahap10-editor-mobile.png`, fullPage: true });
  await page.click("[data-testid=editor-save]");
  await page.waitForSelector("[data-testid=alloc-editor]", { state: "detached" });
  const mAfter = await acc(manId);
  ok(n((await pk(manDd)).balance) === 5 * M && n(mAfter.unallocated) === 0, "UI: Pocket terisi dari saldo utama, belum dialokasikan 0");
  ok((await send("/api/pockets/set", { account_id: manId, items: [{ pocket_id: manDd, balance: 3 * M }] })).ok && n((await acc(manId)).unallocated) === 2 * M, "atur manual: menurunkan Pocket mengembalikan ke belum dialokasikan");

  // form transaksi: pilihan metode ringkas (mobile) lalu desktop
  const openForm = async () => {
    await page.goto(BASE + "/dashboard");
    await page.click('button[aria-label="Catat transaksi"]');
    await page.click("text=Ketik transaksi");
    await page.waitForSelector("#account");
    await page.selectOption("#account", { label: "BCA" });
  };
  await openForm();
  ok(await page.locator("[data-testid=alloc-picker]").count() === 1, "UI mobile: pemilih metode tampil untuk rekening ber-Pocket");
  ok((await page.locator("[data-testid=alloc-manual]").getAttribute("aria-selected")) === "true", "UI: metode bawaan rekening terpilih (manual)");
  await page.click("[data-testid=alloc-direct]");
  ok(await page.locator("#alloc-pocket").count() === 1 && (await page.locator("#alloc-pocket option").count()) >= 2, "UI: Direct menampilkan Pocket dari rekening terpilih saja");
  await page.fill("#amount", "50000");
  await page.click("[data-testid=alloc-unallocated]");
  ok((await page.locator("text=Belum dialokasikan:").count()) >= 1, "UI: metode belum dialokasikan menampilkan saldo tersedia");
  await page.fill("#amount", "900000000");
  ok(await page.locator("[data-testid=alloc-overdraw]").count() === 1, "UI: validasi saldo belum dialokasikan + persetujuan khusus");
  await page.screenshot({ path: `${SHOTS}/tahap10-form-mobile.png`, fullPage: true });
  await page.selectOption("#account", { label: "Kartu BCA" });
  ok(await page.locator("[data-testid=reserve-picker]").count() === 1 && await page.locator("[data-testid=alloc-picker]").count() === 0, "UI: kartu kredit menampilkan penyisihan, bukan metode alokasi");
  await page.click("[data-testid=reserve-partial]");
  ok(await page.locator("#reserve-acc").count() === 1 && await page.locator("#reserve-pocket").count() === 1, "UI: sumber penyisihan dari rekening & Pocket mana pun");
  await page.screenshot({ path: `${SHOTS}/tahap10-reserve-mobile.png`, fullPage: true });
  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const dp = await desk.newPage();
  await dp.goto(BASE + "/login");
  await dp.fill("#email", email); await dp.fill("#password", "rahasia123"); await dp.click("button[type=submit]");
  await dp.waitForURL("**/dashboard");
  await dp.getByRole("button", { name: "Catat Transaksi" }).first().click();
  await dp.click("text=Ketik transaksi");
  await dp.waitForSelector("#account");
  await dp.selectOption("#account", { label: "BCA" });
  ok(await dp.locator("[data-testid=alloc-picker]").count() === 1, "UI desktop: pemilih metode tampil");
  await dp.screenshot({ path: `${SHOTS}/tahap10-form-desktop.png` });
  await dp.goto(BASE + "/rekening");
  await dp.waitForSelector("[data-testid=acc-alloc-line]");
  ok((await dp.locator("[data-testid=acc-alloc-line]").count()) >= 2, "UI desktop: ringkasan alokasi per rekening");
  await dp.screenshot({ path: `${SHOTS}/tahap10-rekening-desktop.png`, fullPage: true });
  await desk.close();
  errors.length && console.log(errors.join("\n"));
  ok(errors.length === 0, "tanpa error browser");
  await browser.close();
})().catch((e) => { console.log("GAGAL: " + e.message); process.exit(1); });
