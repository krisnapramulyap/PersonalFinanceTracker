import assert from "node:assert/strict";
import { test } from "node:test";
import { bestAlternative } from "./speech-alt";

test("alternatif pertama dipakai bila sudah memuat nominal", () => {
  assert.equal(bestAlternative(["beli bensin 50 ribu", "beli bensin lima puluh"]), "beli bensin 50 ribu");
});
test("alternatif lain dipakai bila yang pertama tak memuat nominal", () => {
  assert.equal(bestAlternative(["beli bensin lima puluh rebu", "beli bensin 50 ribu", "beli bensin"]), "beli bensin 50 ribu");
});
test("tanpa nominal sama sekali: yang pertama", () => {
  assert.equal(bestAlternative(["  makan siang ", "makan sore"]), "makan siang");
  assert.equal(bestAlternative([]), "");
});
