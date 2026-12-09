import { test } from "node:test";
import assert from "node:assert/strict";
import { toBase, impliedRate, parseRate, isForeign, formatForeign, formatRate, FOREIGN_CURRENCIES } from "./currency";

test("toBase membulatkan 2 desimal", () => {
  assert.equal(toBase(12.5, 16500), 206250);
  assert.equal(toBase(0.01, 16123.456), 161.23);
  assert.equal(toBase(100, 1), 100);
});
test("impliedRate dari nilai dasar dan asing", () => {
  assert.equal(impliedRate(1_600_000, 100), 16000);
  assert.equal(impliedRate(1000, 0), 0);
  assert.equal(impliedRate(0, 5), 0);
});
test("parseRate membaca format Indonesia/Inggris", () => {
  assert.equal(parseRate("16.500"), 16500);
  assert.equal(parseRate("16.500,25"), 16500.25);
  assert.equal(parseRate("16,500.25"), 16500.25);
  assert.equal(parseRate("16500,5"), 16500.5);
  assert.equal(parseRate("0"), null);
  assert.equal(parseRate("abc"), null);
  assert.equal(parseRate(""), null);
});
test("isForeign hanya mata uang tahap 1 (IDR bukan asing)", () => {
  assert.ok(FOREIGN_CURRENCIES.every((c) => isForeign(c)));
  assert.equal(isForeign("IDR"), false);
  assert.equal(isForeign(null), false);
  assert.equal(isForeign("XXX"), false);
});
test("formatForeign memuat kode mata uang", () => {
  assert.match(formatForeign(12.5, "USD", "en-US"), /USD/);
});
test("formatRate dapat dibaca kembali oleh parseRate", () => {
  for (const r of [16250, 16250.5, 107.5, 17432.1234, 0.0123, 1.1]) assert.equal(parseRate(formatRate(r)), r);
});
