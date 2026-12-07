import test from "node:test";
import assert from "node:assert/strict";
import { adjustmentPlan } from "./adjust";

const acc = { balance: 1_000_000, initial_balance: 500_000, pockets_total: 300_000 };

test("selisih positif menaikkan saldo awal sebesar selisih", () => {
  assert.deepEqual(adjustmentPlan(acc, 1_250_000), { diff: 250_000, newInitial: 750_000, overallocated: 0 });
});
test("selisih negatif menurunkan saldo awal", () => {
  assert.deepEqual(adjustmentPlan(acc, 900_000), { diff: -100_000, newInitial: 400_000, overallocated: 0 });
});
test("tanpa selisih tidak mengubah apa pun", () => {
  assert.deepEqual(adjustmentPlan(acc, 1_000_000), { diff: 0, newInitial: 500_000, overallocated: 0 });
});
test("saldo sebenarnya di bawah total Pocket ditandai overallocated, tidak diblokir", () => {
  assert.equal(adjustmentPlan(acc, 200_000).overallocated, 100_000);
});
test("tanpa error floating point", () => {
  assert.equal(adjustmentPlan({ balance: 0.3, initial_balance: 0, pockets_total: 0 }, 0.1 + 0.2).diff, 0);
});
