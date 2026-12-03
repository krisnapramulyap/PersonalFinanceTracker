import test from "node:test";
import assert from "node:assert/strict";
import { detectMapping, normalizeRows, parseCsv, parseDate, parseMoney, suggestCategory } from "./statement";

test("parseMoney: format Indonesia & internasional", () => {
  assert.equal(parseMoney("1.250.000,50"), 1250000.5);
  assert.equal(parseMoney("1,250,000.50"), 1250000.5);
  assert.equal(parseMoney("Rp 1.250.000"), 1250000);
  assert.equal(parseMoney("1.250"), 1250);          // 3 digit -> ribuan
  assert.equal(parseMoney("12,5"), 12.5);            // 1 digit -> desimal
  assert.equal(parseMoney("1250000"), 1250000);
  assert.equal(parseMoney("-50.000"), -50000);
  assert.equal(parseMoney("(50.000)"), -50000);
  assert.equal(parseMoney("50.000 DB"), -50000);
  assert.equal(parseMoney("50.000 CR"), 50000);
  assert.equal(parseMoney("abc"), null);
  assert.equal(parseMoney(""), null);
});

test("parseDate: berbagai format", () => {
  assert.equal(parseDate("05/03/2025"), "2025-03-05");
  assert.equal(parseDate("5-3-2025"), "2025-03-05");
  assert.equal(parseDate("2025-03-05"), "2025-03-05");
  assert.equal(parseDate("2025-03-05 14:22:10"), "2025-03-05");
  assert.equal(parseDate("05 Mar 2025"), "2025-03-05");
  assert.equal(parseDate("5 Agustus 2025"), "2025-08-05");
  assert.equal(parseDate("05/03/25"), "2025-03-05");
  assert.equal(parseDate("05/03", 2025), "2025-03-05");
  assert.equal(parseDate("05/03"), null);            // tanpa tahun & tanpa default
  assert.equal(parseDate("31/02/2025"), null);       // tanggal tidak ada
  assert.equal(parseDate("PEND 05/03"), null);
});

test("parseCsv: pemisah ; , tab, kutip dan BOM", () => {
  assert.deepEqual(parseCsv("a;b;c\n1;2;3"), [["a", "b", "c"], ["1", "2", "3"]]);
  assert.deepEqual(parseCsv('﻿Tanggal,Ket,Jumlah\n"01/01/2025","Beli, kopi ""enak""","10.000"'), [["Tanggal", "Ket", "Jumlah"], ["01/01/2025", 'Beli, kopi "enak"', "10.000"]]);
  assert.deepEqual(parseCsv("a\tb\r\n1\t2\r\n"), [["a", "b"], ["1", "2"]]);
});

test("detectMapping & normalizeRows: kolom Debit/Kredit terpisah", () => {
  const rows = parseCsv("Rekening: 1234;;;;\nTanggal;Keterangan;Debit;Kredit;Saldo\n01/03/2025;TRF GAJI PT ABC;;7.000.000,00;7.100.000,00\n02/03/2025;INDOMARET;25.000,00;;7.075.000,00\n;Total;25.000;7.000.000;\nxx;rusak;;;");
  const m = detectMapping(rows);
  assert.equal(m.headerRow, 1);
  assert.equal(m.date, 0); assert.equal(m.description, 1); assert.equal(m.debit, 2); assert.equal(m.credit, 3);
  const r = normalizeRows(rows, m);
  assert.deepEqual(r.rows.map((x) => [x.date, x.kind, x.amount]), [["2025-03-01", "income", 7000000], ["2025-03-02", "expense", 25000]]);
  assert.equal(r.skipped.length, 2);   // baris "Total" (tanpa tanggal) & "rusak"
});

test("normalizeRows: satu kolom nominal bertanda dan kolom jenis CR/DB", () => {
  const a = parseCsv("Date,Description,Amount\n2025-03-01,Gaji,5000000\n2025-03-02,Kopi,-30000");
  const ra = normalizeRows(a, detectMapping(a));
  assert.deepEqual(ra.rows.map((x) => x.kind), ["income", "expense"]);
  const b = parseCsv("Tanggal,Keterangan,Jumlah,CR/DB\n01/03/2025,Bayar listrik,300.000,DB\n02/03/2025,Transfer masuk,100.000,CR");
  const rb = normalizeRows(b, detectMapping(b));
  assert.deepEqual(rb.rows.map((x) => [x.kind, x.amount]), [["expense", 300000], ["income", 100000]]);
});

test("detectMapping tanpa judul menebak dari isi", () => {
  const rows = parseCsv("01/03/2025,Beli kopi,-20000\n02/03/2025,Gaji,9000000");
  const m = detectMapping(rows);
  assert.equal(m.headerRow, -1);
  const r = normalizeRows(rows, m);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].kind, "expense");
});

test("suggestCategory memakai nama kategori milik pengguna", () => {
  const cats = [
    { id: "1", name: "Transportasi", kind: "expense" }, { id: "2", name: "Gaji", kind: "income" }, { id: "3", name: "Makanan & Minuman", kind: "expense" },
  ];
  assert.equal(suggestCategory("GOJEK TRIP 123", "expense", cats), "1");
  assert.equal(suggestCategory("TRF GAJI PT ABC", "income", cats), "2");
  assert.equal(suggestCategory("INDOMARET CIPETE", "expense", cats), "3");
  assert.equal(suggestCategory("TRANSFER KE BUDI", "expense", cats), null);
  assert.equal(suggestCategory("GAJI", "expense", cats), null);   // jenis harus cocok
});
