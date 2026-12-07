import test from "node:test";
import assert from "node:assert/strict";
import { normalizePlan } from "./ai-tools";

const T = "2026-12-07";
test("alat di luar daftar dibuang", () => {
  assert.equal(normalizePlan({ calls: [{ tool: "run_sql" }, { tool: "delete_all" }] }, T).length, 0);
});
test("maksimal 3 panggilan dan tanpa duplikat", () => {
  const c = { tool: "balances_summary" };
  assert.equal(normalizePlan({ calls: [c, c, { tool: "cashflow_by_month" }, { tool: "top_merchants" }, { tool: "category_totals" }] }, T).length, 3);
});
test("tanggal tidak valid → 30 hari terakhir, tidak melewati hari ini, urutan dibetulkan", () => {
  const [a] = normalizePlan({ calls: [{ tool: "category_totals", from: "ngawur", to: "2030-01-01" }] }, T);
  assert.equal(a.to, T);
  assert.equal(a.from, "2026-11-08");
  const [b] = normalizePlan({ calls: [{ tool: "category_totals", from: "2026-12-05", to: "2026-12-01" }] }, T);
  assert.deepEqual([b.from, b.to], ["2026-12-01", "2026-12-05"]);
});
test("rentang dibatasi 366 hari; limit & months dijepit", () => {
  const [a] = normalizePlan({ calls: [{ tool: "top_merchants", from: "2000-01-01", to: T, limit: 999, months: -4 }] }, T);
  assert.equal(a.from, "2025-12-06");
  assert.equal(a.limit, 10);
  assert.equal(a.months, 1);
});
test("masukan bukan objek → kosong", () => {
  assert.equal(normalizePlan(null, T).length, 0);
  assert.equal(normalizePlan({ calls: "x" }, T).length, 0);
});
