import assert from "node:assert/strict";
import { test } from "node:test";
import { findAmounts } from "./amount";

const v = (t: string) => findAmounts(t).map((a) => a.value);

test("angka kata majemuk (ucapan)", () => {
  assert.deepEqual(v("bayar dua ribu lima ratus"), [2500]);
  assert.deepEqual(v("satu juta dua ratus ribu"), [1_200_000]);
  assert.deepEqual(v("seratus dua puluh lima ribu"), [125_000]);
  assert.deepEqual(v("seratus dua puluh lima ribu lima ratus"), [125_500]);
  assert.deepEqual(v("dua juta lima ratus ribu"), [2_500_000]);
  assert.deepEqual(v("tiga ratus lima puluh ribu"), [350_000]);
  assert.deepEqual(v("lima belas ribu"), [15_000]);
  assert.deepEqual(v("sebelas ribu"), [11_000]);
  assert.deepEqual(v("seribu lima ratus"), [1500]);
  assert.deepEqual(v("sejuta"), [1_000_000]);
  assert.deepEqual(v("dua miliar"), [2_000_000_000]);
});

test("setengah dan koma", () => {
  assert.deepEqual(v("setengah juta"), [500_000]);
  assert.deepEqual(v("dua setengah juta"), [2_500_000]);
  assert.deepEqual(v("satu setengah juta"), [1_500_000]);
  assert.deepEqual(v("satu koma lima juta"), [1_500_000]);
  assert.deepEqual(v("dua koma dua lima juta"), [2_250_000]);
});

test("slang uang", () => {
  assert.deepEqual(v("beli rokok goceng"), [5000]);
  assert.deepEqual(v("parkir ceban"), [10_000]);
  assert.deepEqual(v("seceng"), [1000]);
  assert.deepEqual(v("gocap"), [50_000]);
  assert.deepEqual(v("cepek"), [100_000]);
  assert.deepEqual(v("2 ceban"), [20_000]);
  assert.deepEqual(v("dua jeti"), [2_000_000]);
  assert.deepEqual(v("3 jeti"), [3_000_000]);
});

test("gabungan angka + satuan", () => {
  assert.deepEqual(v("2 juta 500 ribu"), [2_500_000]);
  assert.deepEqual(v("1 juta 250 ribu"), [1_250_000]);
  assert.deepEqual(v("2 juta dan 500 ribu"), [2_500_000]);
  assert.deepEqual(v("50 ribu dan 20 ribu"), [50_000, 20_000]); // dua nominal terpisah, bukan majemuk
});

test("bukan nominal", () => {
  assert.deepEqual(v("beli dua kopi"), []);
  assert.deepEqual(v("tiga porsi bakso"), []);
  assert.deepEqual(v("makan tiga kali dua puluh ribu"), [20_000]);
  assert.deepEqual(v("lima dua"), []);
});

test("bentuk lama tetap bekerja", () => {
  assert.deepEqual(v("20 ribu"), [20_000]);
  assert.deepEqual(v("Rp 50.000"), [50_000]);
  assert.deepEqual(v("1,5 juta"), [1_500_000]);
  assert.deepEqual(v("seratus ribu"), [100_000]);
  assert.deepEqual(v("seribu"), [1000]);
  assert.deepEqual(v("tiga puluh ribu"), [30_000]);
});
