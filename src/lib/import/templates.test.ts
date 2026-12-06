import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, detectMapping, normalizeRows } from "./statement";
import { applyTemplate, detectTemplate } from "./templates";

function run(csv: string) {
  const grid = parseCsv(csv);
  const id = detectTemplate(grid);
  const { grid: g } = applyTemplate(grid, id);
  return { id, rows: normalizeRows(g, detectMapping(g)).rows };
}

test("BCA: tahun dari periode, DB/CR, baris ringkasan dilewati", () => {
  const { id, rows } = run([
    "Informasi Rekening - Mutasi Rekening", "No. Rekening : 1234567890", "Periode : 01/12/2025 - 31/01/2026",
    "Tanggal Transaksi,Keterangan,Cabang,Jumlah,", "'31/12,TRSF E-BANKING DB WARUNG,0000,\"50,000.00\",DB",
    "'02/01,GAJI JANUARI,0000,\"5,000,000.00\",CR", "PEND,SALDO,,,", "Saldo Awal : 1,000,000.00", "",
  ].join("\n"));
  assert.equal(id, "bca");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.date, r.kind, r.amount]), [["2025-12-31", "expense", 50000], ["2026-01-02", "income", 5000000]]);
});

test("BNI: DB/CR", () => {
  const { id, rows } = run(["Posting Date,Transaction Description,Amount,DB/CR,Balance", "02/03/2025,TRANSFER,\"100,000.00\",D,1", "03/03/2025,SETORAN,\"250,000.00\",C,2"].join("\n"));
  assert.equal(id, "bni");
  assert.deepEqual(rows.map((r) => [r.kind, r.amount]), [["expense", 100000], ["income", 250000]]);
});

test("Mandiri: kolom debit & kredit", () => {
  const { id, rows } = run(["Date,Value Date,Description,Debit,Credit", "05/03/2025,05/03/2025,KOPI,\"20,000\",", "06/03/2025,06/03/2025,GAJI,,\"3,000,000\""].join("\n"));
  assert.equal(id, "mandiri");
  assert.deepEqual(rows.map((r) => [r.kind, r.amount]), [["expense", 20000], ["income", 3000000]]);
});

test("e-wallet: gagal dilewati, arah dari jenis", () => {
  const { id, rows } = run(["Waktu,Jenis,Nama,Jumlah,Status", "2025-03-01 10:00,Pembayaran,Kopi,25000,Berhasil", "2025-03-02 10:00,Top Up,Bank,100000,Berhasil", "2025-03-03 10:00,Pembayaran,Toko,9000,Gagal"].join("\n"));
  assert.equal(id, "ewallet");
  assert.deepEqual(rows.map((r) => [r.kind, r.amount]), [["expense", 25000], ["income", 100000]]);
});

test("berkas umum tetap generic", () => {
  assert.equal(detectTemplate(parseCsv("Tanggal,Keterangan,Debit,Kredit\n01/03/2025,A,100,")), "generic");
});
