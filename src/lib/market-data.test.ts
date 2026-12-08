import test from "node:test";
import assert from "node:assert/strict";
import { isStale, parseRates, TROY_OUNCE_GRAMS, unitPrice } from "./market-data";

test("mem-parse larik Frankfurter v2 dan membuang baris tak valid", () => {
    const r = parseRates([{ date: "2026-12-08", base: "XAU", quote: "IDR", rate: 69055104 }, { date: "x", base: "A", quote: "B", rate: 1 }, { date: "2026-12-08", base: "A", quote: "B", rate: -1 }, null]);
    assert.deepEqual(r, [{ date: "2026-12-08", base: "XAU", quote: "IDR", rate: 69055104 }]);
    assert.deepEqual(parseRates({ rates: {} }), []);
  });
test("harga per gram dari XAU per troy ounce", () => {
    assert.ok(Math.abs(unitPrice(69055104, TROY_OUNCE_GRAMS) - 2220000) < 10000);
    assert.equal(unitPrice(100, 0), 100);
  });
test("basi bila lebih dari 4 hari", () => {
    assert.equal(isStale("2026-12-08", "2026-12-08"), false);
    assert.equal(isStale("2026-12-04", "2026-12-08"), false);
    assert.equal(isStale("2026-12-03", "2026-12-08"), true);
    assert.equal(isStale(null, "2026-12-08"), true);
  });
