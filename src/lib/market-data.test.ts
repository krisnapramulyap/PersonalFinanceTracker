import test from "node:test";
import assert from "node:assert/strict";
import { GOLD_BRANDS, idxCode, parseGoldPrices, isStale, parseIdxPrices, parseRates, TROY_OUNCE_GRAMS, unitPrice } from "./market-data";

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
test("kode saham BEI butuh awalan IDX agar tidak tertukar dengan kripto/valas", () => {
    assert.equal(idxCode("IDXBBCA"), "BBCA");
    assert.equal(idxCode("IDXLINK"), "LINK");
    for (const s of ["LINK", "BBCA", "XAU", "IDX", "IDXAB", "IDXBBCAA", "IDXB1CA"]) assert.equal(idxCode(s), null, s);
  });
test("jawaban IDX Edge: tanggal bawaan hari ini, harga tak valid dibuang", () => {
    const r = parseIdxPrices({ stocks: { BBCA: { last_price: 6225, data_ts: "14:32:07" }, ANTM: { last_price: 3250, source_date: "2026-12-05" }, NOL: { last_price: 0 }, TXT: { last_price: "1" }, MAJU: { last_price: 10, source_date: "2027-01-01" } } }, "2026-12-08");
    assert.deepEqual([...r], [["BBCA", { price: 6225, date: "2026-12-08" }], ["ANTM", { price: 3250, date: "2026-12-05" }], ["MAJU", { price: 10, date: "2026-12-08" }]]);
    assert.equal(parseIdxPrices({ error: "x" }, "2026-12-08").size, 0);
    assert.equal(parseIdxPrices(null, "2026-12-08").size, 0);
  });

const goldRow = (brand: string, resource: string, weight: number, buyback_price: number, updated_at = "2026-12-08 08:00:00") =>
  ({ brand, resource, weight, sell_price: buyback_price + 100000, buyback_price, updated_at });

test("emas per merek: buyback 1 gram terbaru, sumber utama diutamakan", () => {
  const out = parseGoldPrices({ status: "success", data: [
    goldRow("ANTAM", "pegadaian", 1, 9), goldRow("ANTAM", "antam", 1, 2300000, "2026-12-07 08:00:00"), goldRow("Antam", "antam", 1, 2350000),
    goldRow("ANTAM", "antam", 5, 11000000), goldRow("GALERI 24", "galeri24", 1, 2200000),
    goldRow("UBS", "pegadaian", 1, 2100000), goldRow("UBS", "galeri24", 1, 2150000, "2026-12-01 08:00:00"),
    goldRow("EMASKU", "hartadinata", 1, 0),
  ] }, "2026-12-08");
  assert.deepEqual(out.get("GLDANTAM"), { price: 2350000, date: "2026-12-08" });
  assert.equal(out.get("GLDGALERI")?.price, 2200000);
  assert.deepEqual(out.get("GLDUBS"), { price: 2150000, date: "2026-12-01" });
  assert.equal(out.has("GLDEMASKU"), false);
});

test("emas per merek: jawaban rusak kosong; kode muat di external_symbol", () => {
  for (const bad of [null, {}, { data: "x" }, { data: [null] }]) assert.equal(parseGoldPrices(bad, "2026-12-08").size, 0);
  for (const code of Object.keys(GOLD_BRANDS)) assert.match(code, /^[A-Z0-9]{2,10}$/);
});
