import test from "node:test";
import assert from "node:assert/strict";
import { currentBudgetMonth, financialRange, getRange, periodLabelKey, projectSpend, toDateInput } from "./periods";

const pay25 = { mode: "payday" as const, paydayDay: 25 };
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 15, 30);

test("getRange month dengan gajian 25: 25 Nov – 25 Des (eksklusif) menurut tanggal lokal", () => {
  const r = getRange("month", undefined, d(2025, 12, 8), pay25);
  assert.deepEqual([toDateInput(r.start), toDateInput(r.end)], ["2025-11-25", "2025-12-25"]);
  const r2 = getRange("month", undefined, d(2025, 12, 25), pay25);
  assert.deepEqual([toDateInput(r2.start), toDateInput(r2.end)], ["2025-12-25", "2026-01-25"]);
});

test("tanpa cfg / mode month: perilaku lama (bulan kalender)", () => {
  for (const cfg of [undefined, null, { mode: "month" as const }]) {
    const r = getRange("month", undefined, d(2025, 12, 8), cfg);
    assert.deepEqual([toDateInput(r.start), toDateInput(r.end)], ["2025-12-01", "2026-01-01"]);
  }
});

test("periode gajian sebelumnya (back=1) bersambung tanpa celah", () => {
  const cur = financialRange(pay25, d(2025, 12, 8), 0), prev = financialRange(pay25, d(2025, 12, 8), 1);
  assert.equal(toDateInput(prev.end), toDateInput(cur.start));
  assert.equal(toDateInput(prev.start), "2025-10-25");
  const prev2 = financialRange(pay25, d(2026, 1, 3), 1);
  assert.deepEqual([toDateInput(prev2.start), toDateInput(prev2.end)], ["2025-11-25", "2025-12-25"]);
});

test("rentang hari tidak terpengaruh jam; filter 'week/today/year' tetap kalender", () => {
  assert.equal(toDateInput(getRange("week", undefined, d(2025, 12, 8), pay25).start), "2025-12-08");
  assert.equal(toDateInput(getRange("year", undefined, d(2025, 12, 8), pay25).start), "2025-01-01");
});

test("label: gajian hanya mengganti 'bulan ini'", () => {
  assert.equal(periodLabelKey("month", pay25), "period.payday");
  assert.equal(periodLabelKey("month", { mode: "month" }), "period.month");
  assert.equal(periodLabelKey("week", pay25), "period.week");
});

test("label anggaran berjalan = bulan tempat periode dimulai", () => {
  assert.equal(currentBudgetMonth(pay25, d(2025, 12, 8)), "2025-11");
  assert.equal(currentBudgetMonth(pay25, d(2025, 12, 25)), "2025-12");
  assert.equal(currentBudgetMonth(pay25, d(2026, 1, 3)), "2025-12");
  assert.equal(currentBudgetMonth({ mode: "month" }, d(2025, 12, 8)), "2025-12");
});

test("proyeksi belanja mengikuti panjang periode", () => {
  const month = { start: "2025-12-01", end: "2025-12-31", days: 31 };
  assert.equal(projectSpend(100, "2025-12-10", month), 310);
  assert.equal(projectSpend(100, "2025-12-02", month), null);
  assert.equal(projectSpend(100, "2026-01-01", month), null);
  assert.equal(projectSpend(140, "2025-12-08", { start: "2025-11-25", end: "2025-12-24", days: 30 }), 300);
});
