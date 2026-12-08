import test from "node:test";
import assert from "node:assert/strict";
import { buildSource, defaultSourceKind, detectSource } from "./price-source";

test("memetakan sumber ke kode & pembagi", () => {
    assert.deepEqual(buildSource({ kind: "gold_world", arg: "" }), { external_symbol: "XAU", price_divisor: 31.1034768 });
    assert.deepEqual(buildSource({ kind: "gold_brand", arg: "gldantam" }), { external_symbol: "GLDANTAM", price_divisor: 1 });
    assert.deepEqual(buildSource({ kind: "idx", arg: "bbca" }), { external_symbol: "IDXBBCA", price_divisor: 1 });
    assert.deepEqual(buildSource({ kind: "crypto", arg: "BTC" }), { external_symbol: "BTC", price_divisor: 1 });
});
test("menolak masukan tidak valid → manual", () => {
    assert.equal(buildSource({ kind: "idx", arg: "BB" }).external_symbol, null);
    assert.equal(buildSource({ kind: "crypto", arg: "DOGE" }).external_symbol, null);
    assert.equal(buildSource({ kind: "gold_brand", arg: "XYZ" }).external_symbol, null);
    assert.equal(buildSource({ kind: "manual", arg: "BTC" }).external_symbol, null);
});
test("mendeteksi sumber dari data tersimpan", () => {
    assert.equal(detectSource(null).kind, "manual");
    assert.equal(detectSource("XAU", 31.1034768).kind, "gold_world");
    assert.deepEqual({ kind: (detectSource("GLDUBS", 1)).kind, arg: (detectSource("GLDUBS", 1)).arg }, { kind: "gold_brand", arg: "GLDUBS" });
    assert.deepEqual({ kind: (detectSource("IDXBBCA", 1)).kind, arg: (detectSource("IDXBBCA", 1)).arg }, { kind: "idx", arg: "BBCA" });
    assert.deepEqual({ kind: (detectSource("ETH", 1)).kind, arg: (detectSource("ETH", 1)).arg }, { kind: "crypto", arg: "ETH" });
    assert.deepEqual({ kind: (detectSource("USD", 1)).kind, arg: (detectSource("USD", 1)).arg }, { kind: "custom", arg: "USD" });
    assert.equal(detectSource("XAU", 1).kind, "custom");
});
test("bawaan menurut jenis aset", () => {
    assert.equal(defaultSourceKind("gold"), "gold_world");
    assert.equal(defaultSourceKind("stock"), "idx");
    assert.equal(defaultSourceKind("deposit"), "manual");
});
