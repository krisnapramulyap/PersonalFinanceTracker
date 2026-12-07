import test from "node:test";
import assert from "node:assert/strict";
import { parseDate, parseInvestmentCsv, parseNumber, parseType } from "./investment-import";

test("angka format Indonesia dan Inggris", () => {
  assert.equal(parseNumber("1.234,56"), 1234.56);
  assert.equal(parseNumber("1,234.56"), 1234.56);
  assert.equal(parseNumber("Rp 1.500.000"), 1500000);
  assert.equal(parseNumber("1500"), 1500);
  assert.equal(parseNumber("0,5"), 0.5);
  assert.equal(parseNumber("12.5"), 12.5);
  assert.equal(parseNumber("1.234"), 1234);
  assert.equal(parseNumber(""), null);
});
test("tanggal ISO dan dd/mm/yyyy", () => {
  assert.equal(parseDate("2026-03-05"), "2026-03-05");
  assert.equal(parseDate("5/3/2026"), "2026-03-05");
  assert.equal(parseDate("31/02/2026"), null);
  assert.equal(parseDate("kemarin"), null);
});
test("jenis transaksi id/en", () => {
  assert.equal(parseType("Beli"), "buy");
  assert.equal(parseType("SELL"), "sell");
  assert.equal(parseType("Dividen"), "dividend");
  assert.equal(parseType("transfer"), null);
});
test("CSV titik koma, judul Indonesia", () => {
  const r = parseInvestmentCsv("Tanggal;Jenis;Nama;Unit;Harga;Biaya\n01/01/2026;Beli;Reksa A;100;1.000;500\n01/02/2026;Jual;Reksa A;50;1.500,50;0");
  assert.equal(r.errors.length, 0);
  assert.deepEqual(r.rows.map((x) => [x.date, x.type, x.units, x.price, x.fee]), [["2026-01-01", "buy", 100, 1000, 500], ["2026-02-01", "sell", 50, 1500.5, 0]]);
});
test("CSV koma + dividen + baris salah dilaporkan per baris", () => {
  const r = parseInvestmentCsv("date,type,name,units,price,amount\n2026-03-01,dividend,Reksa A,,,3000\n2026-03-02,buy,Reksa A,,10,\n2026-13-01,buy,X,1,1,\n2026-03-03,swap,Y,1,1,");
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].amount, 3000);
  assert.deepEqual(r.errors.map((e) => e.line), [3, 4, 5]);
});
test("judul wajib tidak ada → galat", () => {
  assert.equal(parseInvestmentCsv("a,b\n1,2").errors[0].line, 1);
});
