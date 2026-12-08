import test from "node:test";
import assert from "node:assert/strict";
import { cardSummary, nextOccurrence, prevOccurrence, statementCycles } from "./card-cycle";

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

test("tanggal sebelumnya (<= hari ini), bulan pendek dan awal tahun", () => {
  assert.equal(prevOccurrence(20, "2026-12-08"), "2026-11-20");
  assert.equal(prevOccurrence(8, "2026-12-08"), "2026-12-08");
  assert.equal(prevOccurrence(31, "2026-03-05"), "2026-02-28");
  assert.equal(prevOccurrence(25, "2026-01-10"), "2025-12-25");
});

test("siklus tagihan: berjalan + tercetak, berurutan tanpa celah/tumpang tindih", () => {
  const c = statementCycles("2026-12-08", 20, 10, 3);
  assert.equal(c.length, 4);
  assert.deepEqual(c[0], { start: "2026-11-21", end: "2026-12-20", nextStart: "2026-12-21", due: "2027-01-10", open: true });
  assert.deepEqual(c[1], { start: "2026-10-21", end: "2026-11-20", nextStart: "2026-11-21", due: "2026-12-10", open: false });
  for (let i = 0; i < c.length - 1; i++) assert.equal(c[i + 1].nextStart, c[i].start);
});

test("jatuh tempo di bulan yang sama bila due_day > statement_day; hari cetak = hari ini → siklus baru dimulai besok", () => {
  const c = statementCycles("2026-12-20", 5, 25, 1);
  assert.equal(c[1].end, "2026-12-05"); assert.equal(c[1].due, "2026-12-25");
  const t = statementCycles("2026-12-20", 20, 5, 1);
  assert.deepEqual([t[0].start, t[0].open, t[1].end], ["2026-12-21", true, "2026-12-20"]);
});

test("tanpa tanggal cetak tidak ada siklus; tanpa jatuh tempo due = null; hari 31 dijepit", () => {
  assert.deepEqual(statementCycles("2026-12-08", null, 10), []);
  assert.equal(statementCycles("2026-12-08", 20, null, 1)[1].due, null);
  const c = statementCycles("2026-03-10", 31, null, 1);
  assert.equal(c[1].end, "2026-02-28"); assert.equal(c[0].end, "2026-03-31");
});
