import test from "node:test";
import assert from "node:assert/strict";
import { buildDraft, maturityDate, netInterest, parseDecimal, unitsOf, type AddInput } from "./investment-add";

const base: AddInput = {
  kind: "gold", name: "", amount: 10_000_000, quantity: 5, currentValue: null, since: "2026-01-31",
  gold: { kind: "gold_world", arg: "" }, coin: "BTC", idx: true, inLots: true, months: 6, rate: null, tax: null, rollsOver: false, maturity: "2029-01-31", couponDay: 10,
};

test("emas dunia: XAU dengan pembagi troy ounce; merek: kode GLD dengan pembagi 1", () => {
  const w = buildDraft(base)!;
  assert.equal(w.external_symbol, "XAU"); assert.equal(w.price_divisor, 31.1034768); assert.equal(w.name, "Emas"); assert.equal(w.units, 5);
  const b = buildDraft({ ...base, gold: { kind: "gold_brand", arg: "GLDANTAM" }, name: "Emas Antam" })!;
  assert.equal(b.external_symbol, "GLDANTAM"); assert.equal(b.price_divisor, 1); assert.equal(b.name, "Emas Antam");
});

test("saham BEI: lot dikali 100 lembar, kode IDX+4 huruf; luar negeri tanpa harga otomatis", () => {
  const s = buildDraft({ ...base, kind: "stock", name: "bbca", quantity: 2 })!;
  assert.equal(s.units, 200); assert.equal(s.external_symbol, "IDXBBCA"); assert.equal(s.name, "BBCA");
  assert.equal(buildDraft({ ...base, kind: "stock", name: "bbca", quantity: 2, inLots: false })!.units, 2);
  assert.equal(buildDraft({ ...base, kind: "stock", name: "AAPL", idx: false })!.external_symbol, null);
  assert.equal(buildDraft({ ...base, kind: "stock", name: "BBC" }), null); // kode BEI harus 4 huruf
});

test("kripto memakai koin terpilih; koin tak dikenal ditolak", () => {
  const c = buildDraft({ ...base, kind: "crypto", coin: "ETH", quantity: 0.5 }, "Ethereum")!;
  assert.equal(c.external_symbol, "ETH"); assert.equal(c.name, "Ethereum"); assert.equal(c.symbol, "ETH");
  assert.equal(buildDraft({ ...base, kind: "crypto", coin: "DOGE" }), null);
});

test("reksa dana/lainnya: nilai sekarang opsional (default = modal)", () => {
  assert.equal(buildDraft({ ...base, kind: "mutual_fund", name: "RD", currentValue: null })!.market_value, 10_000_000);
  assert.equal(buildDraft({ ...base, kind: "other", name: "Aset", currentValue: 12_000_000 })!.market_value, 12_000_000);
  assert.equal(buildDraft({ ...base, kind: "other", name: "" }), null);
});

test("deposito & SBN: catatan, jatuh tempo, perkiraan bunga bersih", () => {
  const d = buildDraft({ ...base, kind: "deposit", name: "Deposito BRI", months: 12, rate: 5, tax: 20 })!;
  assert.match(d.note!, /tenor 12 bulan/); assert.match(d.note!, /jatuh tempo 31\/01\/2027/); assert.match(d.note!, /bunga 5%/);
  assert.equal(buildDraft({ ...base, kind: "bond", name: "SR021", rate: null }), null);
  const b = buildDraft({ ...base, kind: "bond", name: "sr021", rate: 6.5 })!;
  assert.equal(b.name, "SR021"); assert.match(b.note!, /kupon 6.5%/);
  assert.equal(netInterest(10_000_000, 5, 12, 20), 400000);
  assert.equal(netInterest(12_000_000, 6, 1, 10), 54000);
});

test("tanggal jatuh tempo menjaga akhir bulan", () => {
  assert.equal(maturityDate("2026-01-31", 1), "2026-02-28");
  assert.equal(maturityDate("2026-03-15", 6), "2026-09-15");
});

test("tanpa modal atau jumlah tidak ada draf", () => {
  assert.equal(buildDraft({ ...base, amount: 0 }), null);
  assert.equal(buildDraft({ ...base, quantity: null }), null);
  assert.equal(unitsOf({ ...base, kind: "mutual_fund" }), null);
});

test("parseDecimal: koma/titik desimal vs pemisah ribuan", () => {
  assert.equal(parseDecimal("6,5"), 6.5); assert.equal(parseDecimal("6.5"), 6.5); assert.equal(parseDecimal("0.5"), 0.5);
  assert.equal(parseDecimal("1.250"), 1250); assert.equal(parseDecimal("1.250,75"), 1250.75); assert.equal(parseDecimal("12.345.678"), 12345678);
  assert.equal(parseDecimal("0,00000001"), 1e-8); assert.equal(parseDecimal(""), null); assert.equal(parseDecimal("abc"), null);
});
