import test from "node:test";
import assert from "node:assert/strict";
import { cardSummary, nextOccurrence } from "./card-cycle";

test("tanggal berikutnya: bulan ini bila belum lewat, bulan depan bila sudah", () => {
  assert.equal(nextOccurrence(25, "2026-12-07"), "2026-12-25");
  assert.equal(nextOccurrence(7, "2026-12-07"), "2026-12-07");
  assert.equal(nextOccurrence(5, "2026-12-07"), "2027-01-05");
});
test("hari 31 memakai hari terakhir bulan pendek", () => {
  assert.equal(nextOccurrence(31, "2026-02-10"), "2026-02-28");
  assert.equal(nextOccurrence(31, "2026-04-30"), "2026-04-30");
  assert.equal(nextOccurrence(30, "2026-02-28"), "2026-02-28");
  assert.equal(nextOccurrence(30, "2026-03-01"), "2026-03-30");
  assert.equal(nextOccurrence(29, "2028-02-10"), "2028-02-29");
});
test("pemakaian limit: tagihan berjalan dari saldo negatif", () => {
  const s = cardSummary({ limit: 10_000_000, balance: -2_500_000, statementDay: 25, dueDay: 12 }, "2026-12-07");
  assert.equal(s.used, 2_500_000);
  assert.equal(s.available, 7_500_000);
  assert.equal(s.utilizationPct, 25);
  assert.equal(s.nextDue, "2026-12-12");
  assert.equal(s.daysToDue, 5);
  assert.equal(s.nextStatement, "2026-12-25");
});
test("kelebihan bayar (saldo positif) tidak dihitung pemakaian; tanpa limit tidak ada sisa/persentase", () => {
  assert.equal(cardSummary({ limit: 1000, balance: 500, statementDay: null, dueDay: null }, "2026-12-07").used, 0);
  const s = cardSummary({ limit: null, balance: -100, statementDay: null, dueDay: null }, "2026-12-07");
  assert.deepEqual([s.available, s.utilizationPct, s.nextDue, s.daysToDue], [null, null, null, null]);
});
test("pemakaian melebihi limit: sisa 0, persentase > 100", () => {
  const s = cardSummary({ limit: 1000, balance: -1500, statementDay: null, dueDay: null }, "2026-12-07");
  assert.deepEqual([s.available, s.utilizationPct], [0, 150]);
});
