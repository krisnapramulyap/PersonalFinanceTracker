import test from "node:test";
import assert from "node:assert/strict";
import { ccFunding } from "./credit";

test("sebagian tagihan tercakup", () => {
  assert.deepEqual(ccFunding(-1_000_000, 400_000), { outstanding: 1_000_000, reserved: 400_000, unreserved: 600_000, excess: 0, coveragePct: 40 });
});
test("tercakup penuh dan berlebih", () => {
  const f = ccFunding(-500_000, 800_000);
  assert.equal(f.unreserved, 0); assert.equal(f.excess, 300_000); assert.equal(f.coveragePct, 100);
});
test("tanpa tagihan: penuh; saldo positif (kelebihan bayar) bukan tagihan", () => {
  assert.equal(ccFunding(0, 0).coveragePct, 100);
  const f = ccFunding(250_000, 100_000);
  assert.equal(f.outstanding, 0); assert.equal(f.excess, 100_000);
});
test("pembulatan sen tanpa selisih floating", () => {
  const f = ccFunding(-0.3, 0.1 + 0.2 - 0.1);
  assert.equal(f.unreserved, 0.1);
});
