import test from "node:test";
import assert from "node:assert/strict";
import { bearerToken } from "./bearer";
import { areaOfApi } from "./permissions";

const T = "abcdefghijklmnopqrstuvwxyz0123456789_-ABCDEFG";

test("bearerToken: hanya bentuk 'Bearer <token>' yang sah", () => {
  assert.equal(bearerToken(`Bearer ${T}`), T);
  assert.equal(bearerToken(`  Bearer   ${T} `), T);
  assert.equal(bearerToken(`bearer ${T}`), null);       // skema peka huruf besar-kecil
  assert.equal(bearerToken("Bearer pendek"), null);     // token terlalu pendek
  assert.equal(bearerToken(`Basic ${T}`), null);
  assert.equal(bearerToken(`Bearer ${T} extra`), null);
  assert.equal(bearerToken(null), null);
  assert.equal(bearerToken(undefined), null);
});

test("izin /api/v1/* sama dengan /api/*", () => {
  for (const p of ["entries", "accounts/123", "budgets", "bills/1/pay", "debts", "savings", "categories", "backup/restore", "preferences"]) {
    assert.equal(areaOfApi(`/api/v1/${p}`), areaOfApi(`/api/${p}`), p);
  }
  assert.equal(areaOfApi("/api/v1/entries"), "transactions");
});
