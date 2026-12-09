import test from "node:test";
import assert from "node:assert/strict";
import { runBatch } from "./batch";

test("galat satu item tidak menghentikan yang lain", async () => {
  const seen: number[] = [];
  const r = await runBatch([1, 2, 3, 4], async (n) => { seen.push(n); if (n === 2) throw new Error("x"); return n !== 3; }, { max: 10, budgetMs: 1000 });
  assert.deepEqual(seen, [1, 2, 3, 4]);
  assert.deepEqual(r, { ran: 4, failed: 2, skipped: 0 });
});

test("batas jumlah dan batas waktu menyisakan sisanya", async () => {
  const r1 = await runBatch([1, 2, 3, 4, 5], async () => true, { max: 2, budgetMs: 1000 });
  assert.deepEqual(r1, { ran: 2, failed: 0, skipped: 3 });
  let t = 0;
  const r2 = await runBatch([1, 2, 3, 4], async () => { t += 600; return true; }, { max: 10, budgetMs: 1000, now: () => t });
  assert.deepEqual(r2, { ran: 2, failed: 0, skipped: 2 });
});
