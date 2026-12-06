import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCompact, formatRupiah, formatRupiahRaw, setAmountsHidden, areAmountsHidden, MASK } from "./format";

test("nominal disembunyikan: formatRupiah dan formatCompact diganti topeng, Raw tetap angka asli", () => {
  setAmountsHidden(false);
  assert.equal(formatRupiah(1250000, "id"), "Rp1.250.000");
  setAmountsHidden(true);
  try {
    assert.ok(areAmountsHidden());
    assert.equal(formatRupiah(1250000, "id"), MASK);
    assert.equal(formatRupiah(-5, "en"), MASK);
    assert.equal(formatCompact(1500000, "id"), "•••");
    assert.equal(formatRupiahRaw(1250000, "id"), "Rp1.250.000");
  } finally { setAmountsHidden(false); }
  assert.equal(formatRupiah(1000, "id"), "Rp1.000");
});
