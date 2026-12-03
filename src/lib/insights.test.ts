import test from "node:test";
import assert from "node:assert/strict";
import { buildInsights, type InsightInput } from "./insights";

const base: InsightInput = {
  today: "2025-03-15", daysElapsed: 15, daysInMonth: 31,
  curIncome: 0, curExpense: 0, prevIncome: 0, prevExpense: 0, avgMonthlyExpense: 0,
  categories: [], budgets: [], totalBalance: 0, savingsTotal: 0, subscriptionsMonthly: 0,
  debtPayable: 0, debtReceivable: 0, upcoming: [], largestExpense: null,
};
const ids = (i: InsightInput) => buildInsights(i).map((x) => x.id);

test("tanpa data -> hanya ajakan mencatat", () => {
  assert.deepEqual(ids(base), ["no-data"]);
});

test("pengeluaran melebihi pemasukan -> bad, urutan paling atas", () => {
  const r = buildInsights({ ...base, curIncome: 1_000_000, curExpense: 1_500_000, largestExpense: { description: "TV", amount: 900_000, date: "2025-03-02" } });
  assert.equal(r[0].id, "overspend");
  assert.equal(r[0].tone, "bad");
  assert.match(r[0].detail, /500\.000/);
});

test("proyeksi naik >15% dari bulan lalu -> warn dengan angka proyeksi", () => {
  const r = buildInsights({ ...base, curIncome: 9_000_000, curExpense: 1_500_000, prevExpense: 2_000_000 });
  const p = r.find((x) => x.id === "projection-up");
  assert.ok(p);
  assert.match(p.detail, /3\.100\.000/); // 1.5jt/15*31
});

test("proyeksi tidak dibuat bila baru <3 hari", () => {
  assert.ok(!ids({ ...base, daysElapsed: 2, curExpense: 500_000, prevExpense: 100_000 }).some((x) => x.startsWith("projection")));
});

test("rasio sisa pemasukan sehat -> good; tipis -> warn", () => {
  assert.ok(ids({ ...base, curIncome: 10_000_000, curExpense: 5_000_000 }).includes("good-savings"));
  assert.ok(ids({ ...base, curIncome: 10_000_000, curExpense: 9_500_000 }).includes("low-savings"));
});

test("anggaran: lewat -> bad, 80% -> warn, aman -> tidak ada", () => {
  const r = ids({ ...base, daysElapsed: 3, curExpense: 1, budgets: [
    { name: "Makan", amount: 500_000, spent: 600_000 },
    { name: "Transport", amount: 500_000, spent: 420_000 },
    { name: "Hobi", amount: 500_000, spent: 10_000 },
  ] });
  assert.ok(r.includes("budget-over-Makan"));
  assert.ok(r.includes("budget-near-Transport"));
  assert.ok(!r.some((x) => x.includes("Hobi")));
});

test("jatuh tempo: terlambat -> bad, <=7 hari -> warn, jauh -> diabaikan", () => {
  const r = buildInsights({ ...base, upcoming: [
    { type: "bill", name: "Listrik", date: "2025-03-10", amount: 300_000 },
    { type: "subscription", name: "Netflix", date: "2025-03-18", amount: 54_000 },
    { type: "bill", name: "Pajak", date: "2025-04-30", amount: 1_000_000 },
  ] });
  assert.equal(r.find((x) => x.id === "late")?.tone, "bad");
  const soon = r.find((x) => x.id === "soon");
  assert.ok(soon && soon.detail.includes("Netflix") && !soon.detail.includes("Pajak"));
});

test("lonjakan kategori butuh kenaikan >=50% dan >=Rp100.000", () => {
  const r = ids({ ...base, curExpense: 1, categories: [
    { name: "Belanja", cur: 900_000, prev: 400_000 },
    { name: "Kopi", cur: 60_000, prev: 20_000 },
  ] });
  assert.ok(r.includes("spike-Belanja"));
  assert.ok(!r.includes("spike-Kopi"));
});

test("dana darurat: <1 bulan bad, 6+ bulan good", () => {
  assert.ok(ids({ ...base, curExpense: 1, avgMonthlyExpense: 3_000_000, totalBalance: 1_000_000 }).includes("emergency-low"));
  assert.ok(ids({ ...base, curExpense: 1, avgMonthlyExpense: 3_000_000, totalBalance: 20_000_000 }).includes("emergency-good"));
});
