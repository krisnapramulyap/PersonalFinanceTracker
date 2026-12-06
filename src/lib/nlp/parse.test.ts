import assert from "node:assert/strict";
import { test } from "node:test";
import { findAmounts } from "./amount";
import { parseTransactions, splitClauses } from "./parse";

const accounts = [
  { id: "cash", name: "Uang Tunai", type: "cash" },
  { id: "bca", name: "BCA", type: "bank" },
  { id: "mandiri", name: "Mandiri", type: "bank" },
  { id: "dana", name: "DANA", type: "ewallet" },
  { id: "gopay", name: "GoPay", type: "ewallet" },
];
const now = new Date(2026, 11, 2, 15, 0, 0); // 2 Des 2026 15:00
const parse = (t: string) => parseTransactions(t, { accounts, now });

test("nominal: berbagai format", () => {
  const v = (s: string) => findAmounts(s).map((a) => a.value);
  assert.deepEqual(v("nasi goreng 20 ribu"), [20000]);
  assert.deepEqual(v("bensin 50rb"), [50000]);
  assert.deepEqual(v("gaji 7 juta"), [7000000]);
  assert.deepEqual(v("tabungan 1,5 juta"), [1500000]);
  assert.deepEqual(v("bayar Rp 1.250.000"), [1250000]);
  assert.deepEqual(v("bayar 350.000"), [350000]);
  assert.deepEqual(v("beli kopi 25k"), [25000]);
  assert.deepEqual(v("dua puluh lima ribu"), [25000]);
  assert.deepEqual(v("seratus ribu"), [100000]);
  assert.deepEqual(v("setengah juta"), [500000]);
  assert.deepEqual(v("tiga ratus lima puluh ribu"), [350000]);
  assert.deepEqual(v("beli 2 porsi tanggal 5"), []); // angka kecil bukan nominal
});

test("Tadi beli nasi goreng 20 ribu.", () => {
  const [t] = parse("Tadi beli nasi goreng 20 ribu.");
  assert.equal(t.kind, "expense");
  assert.equal(t.amount, 20000);
  assert.equal(t.categoryName, "Makanan & Minuman");
  assert.equal(t.description, "Beli nasi goreng");
});

test("Beli bensin 50 ribu pakai cash.", () => {
  const [t] = parse("Beli bensin 50 ribu pakai cash.");
  assert.equal(t.kind, "expense");
  assert.equal(t.categoryName, "Transportasi");
  assert.equal(t.accountId, "cash");
  assert.equal(t.description, "Beli bensin");
});

test("Barusan transfer 500 ribu ke rekening BCA.", () => {
  const [t] = parse("Barusan transfer 500 ribu ke rekening BCA.");
  assert.equal(t.kind, "transfer");
  assert.equal(t.amount, 500000);
  assert.equal(t.toAccountId, "bca");
  assert.equal(t.accountId, null); // asal belum disebut -> dipilih pengguna
});

test("transfer dengan dua rekening", () => {
  const [t] = parse("transfer 500 ribu dari BCA ke DANA");
  assert.equal(t.kind, "transfer");
  assert.equal(t.accountId, "bca");
  assert.equal(t.toAccountId, "dana");
});

test("transfer ke orang (bukan rekening sendiri) = pengeluaran", () => {
  const [t] = parse("transfer 100 ribu ke Andi");
  assert.equal(t.kind, "expense");
});

test("Saya menerima gaji 7 juta.", () => {
  const [t] = parse("Saya menerima gaji 7 juta.");
  assert.equal(t.kind, "income");
  assert.equal(t.amount, 7000000);
  assert.equal(t.categoryName, "Gaji");
});

test("Bayar listrik 350 ribu dari Mandiri.", () => {
  const [t] = parse("Bayar listrik 350 ribu dari Mandiri.");
  assert.equal(t.kind, "expense");
  assert.equal(t.categoryName, "Tagihan");
  assert.equal(t.accountId, "mandiri");
});

test("Saya meminjamkan uang kepada Andi sebesar 200 ribu.", () => {
  const [t] = parse("Saya meminjamkan uang kepada Andi sebesar 200 ribu.");
  assert.equal(t.kind, "debt_receivable");
  assert.equal(t.amount, 200000);
  assert.equal(t.person, "Andi");
});

test("huruf kecil semua (hasil pengenalan suara)", () => {
  const [t] = parse("saya meminjamkan uang kepada andi sebesar 200 ribu");
  assert.equal(t.kind, "debt_receivable");
  assert.equal(t.person, "Andi");
});

test("Hari ini bayar cicilan motor 800 ribu.", () => {
  const [t] = parse("Hari ini bayar cicilan motor 800 ribu.");
  assert.equal(t.kind, "expense");
  assert.equal(t.categoryName, "Cicilan");
  assert.equal(t.amount, 800000);
});

test("meminjam uang dari Budi", () => {
  const [t] = parse("pinjam uang dari Budi 500 ribu");
  assert.equal(t.kind, "debt_payable");
  assert.equal(t.person, "Budi");
});

test("membayar utang ke Andi", () => {
  const [t] = parse("saya bayar utang ke Andi 100 ribu pakai BCA");
  assert.equal(t.kind, "debt_repay");
  assert.equal(t.person, "Andi");
  assert.equal(t.accountId, "bca");
});

test("Andi bayar utang kepada saya", () => {
  const [t] = parse("Andi bayar utang 200 ribu ke BCA");
  assert.equal(t.kind, "debt_collect");
  assert.equal(t.person, "Andi");
  assert.equal(t.accountId, "bca");
});

test("beberapa transaksi dalam satu perintah", () => {
  const items = parse("Tadi beli nasi goreng 20 ribu dan bensin 50 ribu pakai cash, lalu saya menerima gaji 7 juta");
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => i.kind), ["expense", "expense", "income"]);
  assert.deepEqual(items.map((i) => i.amount), [20000, 50000, 7000000]);
  assert.equal(items[1].accountId, "cash");
  assert.equal(items[0].accountId, null);
});

test("tanggal & waktu: kemarin, tadi pagi, N hari lalu, tanggal", () => {
  const y = parse("kemarin beli kopi 25 ribu")[0].occurredAt;
  assert.equal(y.getDate(), 1);
  const pagi = parse("tadi pagi sarapan 15 ribu")[0].occurredAt;
  assert.equal(pagi.getDate(), 2);
  assert.equal(pagi.getHours(), 7);
  const lalu = parse("3 hari lalu beli buku 80 ribu")[0].occurredAt;
  assert.equal(lalu.getDate(), 29);
  assert.equal(lalu.getMonth(), 10);
  const tgl = parse("tanggal 25 bayar internet 300 ribu")[0].occurredAt;
  assert.equal(tgl.getDate(), 25);
  assert.equal(tgl.getMonth(), 10); // 25 > hari ini (2) -> bulan lalu
});

test("tanggal tidak pernah di masa depan", () => {
  const [t] = parse("tadi malam makan 30 ribu"); // 20:00 > 15:00 sekarang
  assert.ok(t.occurredAt.getTime() <= now.getTime());
});

test("tanpa nominal -> diabaikan", () => {
  assert.deepEqual(parse("halo apa kabar"), []);
});

test("pemisahan kalimat tidak memecah angka", () => {
  assert.deepEqual(splitClauses("beli laptop Rp 1.250.000 dan mouse 150 ribu"), ["beli laptop Rp 1.250.000", "mouse 150 ribu"]);
  assert.deepEqual(splitClauses("tabungan 1,5 juta"), ["tabungan 1,5 juta"]);
});

test("ucapan: angka kata majemuk dan slang dalam kalimat", () => {
  const amt = (t: string) => parseTransactions(t, { accounts: [], now: new Date(2026, 11, 2, 12) }).map((i) => i.amount);
  assert.deepEqual(amt("bayar listrik dua ratus lima puluh ribu"), [250_000]);
  assert.deepEqual(amt("tadi beli kopi goceng"), [5000]);
  assert.deepEqual(amt("bayar parkir ceban dan makan siang dua puluh lima ribu"), [10_000, 25_000]);
  assert.deepEqual(amt("terima gaji lima juta dua ratus ribu"), [5_200_000]);
  assert.deepEqual(amt("bayar kos 1 juta 500 ribu"), [1_500_000]);
  assert.deepEqual(amt("beli tiket dua setengah juta"), [2_500_000]);
});

// ---- analis ketikan: banyak transaksi, kategori otomatis, utang/piutang
const ACC = [{ id: "cash", name: "Uang Tunai", type: "cash" }, { id: "bca", name: "BCA", type: "bank" }, { id: "dana", name: "DANA", type: "ewallet" }];
const run = (text: string, categories?: { name: string; kind: "income" | "expense" }[]) => parseTransactions(text, { accounts: ACC, now: new Date(2026, 11, 5, 14, 0), categories });
const sum = (r: ReturnType<typeof run>) => r.map((x) => `${x.kind}:${x.amount}:${x.categoryName ?? x.person ?? ""}`);

test("analis: dua belanja tanpa pemisah masuk kategori masing-masing", () => {
  assert.deepEqual(sum(run("beli sabun 5.500 beli makan 12.000")), ["expense:5500:Kebutuhan Rumah", "expense:12000:Makanan & Minuman"]);
});
test("analis: tanpa kata kerja kedua", () => {
  assert.deepEqual(sum(run("beli sabun 5.500 makan siang 18rb")), ["expense:5500:Kebutuhan Rumah", "expense:18000:Makanan & Minuman"]);
});
test("analis: daftar dipisah koma, nominal di belakang nama", () => {
  assert.deepEqual(sum(run("sabun 5500, makan 12000, bensin 20000, netflix 54rb")), ["expense:5500:Kebutuhan Rumah", "expense:12000:Makanan & Minuman", "expense:20000:Transportasi", "expense:54000:Hiburan"]);
});
test("analis: rekening 'pakai BCA' tetap milik transaksi pertamanya", () => {
  const r = run("bayar listrik 250rb pakai BCA beli kopi 5rb");
  assert.equal(r.length, 2);
  assert.equal(r[0].accountId, "bca"); assert.equal(r[0].categoryName, "Tagihan");
  assert.equal(r[1].categoryName, "Makanan & Minuman");
});
test("analis: campur pengeluaran, pemasukan, dan piutang dalam satu pesan", () => {
  const r = run("beli bensin 30rb terima gaji 5jt pinjamkan budi 200rb");
  assert.deepEqual(r.map((x) => x.kind), ["expense", "income", "debt_receivable"]);
  assert.equal(r[2].person, "Budi");
});
test("analis: utang — kasbon, ngutang ke warung, talangin", () => {
  assert.deepEqual(run("kasbon dari pak joko 500rb").map((x) => [x.kind, x.amount]), [["debt_payable", 500000]]);
  const w = run("ngutang ke bu sri 50rb"); assert.equal(w[0].kind, "debt_payable"); assert.equal(w[0].person, "Sri");
  const t = run("nalangin andi 75rb"); assert.equal(t[0].kind, "debt_receivable"); assert.equal(t[0].person, "Andi");
});
test("analis: kategori buatan pengguna dipakai bila disebut", () => {
  const r = run("beli pasir kucing 45rb", [{ name: "Kucing", kind: "expense" }]);
  assert.equal(r[0].categoryName, "Kucing");
});
test("analis: nominal tunggal dengan 'dan' tetap satu transaksi", () => {
  assert.equal(run("makan nasi goreng dan es teh 25rb").length, 1);
});

// ---- mengalir: catatan per baris seperti diketik pengguna
const ACC2 = [
  { id: "cash", name: "Uang Tunai", type: "cash" }, { id: "bca", name: "BCA", type: "bank" },
  { id: "ccbca", name: "CC BCA", type: "credit_card" }, { id: "dki", name: "Bank DKI", type: "bank" },
];
const flow = `beli makan ayam
goreng 15.000 pake cc bca
transfer ke nindya 150.000 untuk pinjaman sementara untuk coaching
uang masuk dari a 30.000 uang patungan
transfer dari bank dki 3.000.000 ke bank dki 3.000.000 kena admin bank 2.500`;
test("mengalir: lima baris contoh pengguna jadi lima transaksi yang tepat", () => {
  const r = parseTransactions(flow, { accounts: ACC2, now: new Date(2026, 11, 5, 14) });
  assert.equal(r.length, 5);
  assert.deepEqual([r[0].kind, r[0].amount, r[0].accountId, r[0].categoryName, r[0].description], ["expense", 15000, "ccbca", "Makanan & Minuman", "Beli makan ayam goreng"]);
  assert.deepEqual([r[1].kind, r[1].amount, r[1].person, r[1].description], ["debt_receivable", 150000, "Nindya", "Pinjaman sementara untuk coaching"]);
  assert.deepEqual([r[2].kind, r[2].amount, r[2].accountId], ["income", 30000, null]);
  assert.deepEqual([r[3].kind, r[3].amount, r[3].accountId], ["transfer", 3000000, "dki"]);
  assert.deepEqual([r[4].kind, r[4].amount, r[4].accountId, r[4].categoryName], ["expense", 2500, "dki", "Tagihan"]);
});
test("mengalir: 'uang masuk' tidak dikira rekening Uang Tunai; 'cc bca' lebih spesifik dari 'bca'", () => {
  assert.equal(parseTransactions("uang masuk 50rb", { accounts: ACC2 })[0].accountId, null);
  assert.equal(parseTransactions("beli kopi 20rb pake cc bca", { accounts: ACC2 })[0].accountId, "ccbca");
  assert.equal(parseTransactions("beli kopi 20rb pake bca", { accounts: ACC2 })[0].accountId, "bca");
});
test("mengalir: transfer sebut nominal dua kali = satu transfer; sumber = tujuan dikosongkan", () => {
  const r = parseTransactions("transfer dari bca 500rb ke cc bca 500rb", { accounts: ACC2 });
  assert.equal(r.length, 1); assert.deepEqual([r[0].accountId, r[0].toAccountId], ["bca", "ccbca"]);
});

// ---- konfirmasi bila ambigu; kalimat transfer + admin + 'uang masuk sejumlah tersebut'
const ACC3 = [
  { id: "cash", name: "Uang Tunai", type: "cash" }, { id: "bca", name: "BCA", type: "bank" },
  { id: "dki", name: "Bank DKI", type: "bank" }, { id: "bcag", name: "BCA Giro", type: "bank" },
];
const p3 = (t: string, acc = ACC3) => parseTransactions(t, { accounts: acc, now: new Date(2026, 11, 5, 14) });
test("kalimat: trf DKI ke BCA, admin dari DKI-nya, uang masuk BCA sejumlah tersebut = satu transfer + admin, tanpa pemasukan ganda", () => {
  const r = p3("trf dari bank dki ke bank bca 3.000.000 dan kena admin 2.500 dari bank dkinya, uang masuk ke rekening bca sejumlah tersebut");
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].kind, r[0].amount, r[0].accountId, r[0].toAccountId, r[0].ambiguities], ["transfer", 3000000, "dki", "bca", undefined]);
  assert.deepEqual([r[1].kind, r[1].amount, r[1].accountId], ["expense", 2500, "dki"]);
});
test("kalimat: 'uang masuk ke bca sejumlah tersebut' tanpa transfer = pemasukan sebesar nominal sebelumnya", () => {
  const r = p3("jual barang 50rb, uang masuk ke bca sejumlah tersebut");
  assert.equal(r.length, 2); assert.deepEqual([r[1].kind, r[1].amount, r[1].accountId], ["income", 50000, "bca"]);
});
test("ambigu: tujuan sama dengan sumber / tidak disebut / orang tanpa kata pinjaman", () => {
  assert.deepEqual(p3("transfer dari bank dki 3jt ke bank dki")[0].ambiguities, [{ field: "toAccountId", reason: "same" }]);
  assert.deepEqual(p3("transfer dari dki 500rb")[0].ambiguities, [{ field: "toAccountId", reason: "unmatched" }]);
  const k = p3("transfer ke nindya 150.000")[0];
  assert.deepEqual([k.kind, k.person, k.ambiguities], ["expense", "Nindya", [{ field: "kind", reason: "personOrLoan" }]]);
});
test("ambigu: dua rekening mirip tanpa nama persis; nama persis menang", () => {
  const two = [{ id: "g", name: "BCA Giro", type: "bank" }, { id: "t", name: "BCA Tabungan", type: "bank" }];
  assert.deepEqual(p3("beli kopi 20rb pake bca", two)[0].ambiguities, [{ field: "accountId", reason: "multiple", candidates: ["g", "t"] }]);
  assert.equal(p3("beli kopi 20rb pake bca")[0].ambiguities, undefined);
  assert.equal(p3("beli kopi 20rb pake bca")[0].accountId, "bca");
});
test("kalimat jelas tidak memicu konfirmasi", () => {
  for (const t of ["beli sabun 5.500", "transfer 500rb dari bca ke bank dki", "terima gaji 5jt ke bca", "pinjamkan budi 200rb"]) for (const i of p3(t)) assert.equal(i.ambiguities, undefined, t);
});

// transfer antar rekening tanpa kata "transfer", dan penarikan tunai
const XF = (text: string) => parseTransactions(text, { accounts: ACC, now: new Date(2026, 11, 5, 14, 0) }).map((x) => `${x.kind}:${x.amount}:${x.accountId ?? "-"}>${x.toAccountId ?? "-"}`);
test("transfer: dua rekening milik sendiri tanpa kata 'transfer'", () => {
  assert.deepEqual(XF("dari bca ke dana 100rb"), ["transfer:100000:bca>dana"]);
  assert.deepEqual(XF("bca ke dana 100rb"), ["transfer:100000:bca>dana"]);
  assert.deepEqual(XF("mindahin 100rb dari bca ke dana"), ["transfer:100000:bca>dana"]);
  assert.deepEqual(XF("pindahin 250rb dari bca ke uang tunai"), ["transfer:250000:bca>cash"]);
});
test("transfer: kalimat belanja dengan 'ke' tetap pengeluaran", () => {
  assert.deepEqual(XF("beli tiket ke bandung 200rb pake bca"), ["expense:200000:bca>-"]);
});
test("tarik tunai / ambil uang di ATM: dari bank ke tunai", () => {
  assert.deepEqual(XF("tarik tunai 500rb dari bca"), ["transfer:500000:bca>cash"]);
  assert.deepEqual(XF("ambil uang di atm 500rb dari bca"), ["transfer:500000:bca>cash"]);
});
