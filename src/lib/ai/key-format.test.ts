import test from "node:test";
import assert from "node:assert/strict";
import { KEY_FORMAT } from "./key-format";

test("kunci lama (AIza) dan kunci auth (AQ.) diterima", () => {
  assert.ok(KEY_FORMAT.test("AIzaSyExampleExampleExample_12345"));
  assert.ok(KEY_FORMAT.test("AQ.Ab8RN6ExampleExampleExample-Example_0123456789"));
});

test("teks pendek, berspasi, atau berbaris baru ditolak", () => {
  for (const bad of ["pendek", "AQ.Ab8RN6 Example Example Example", "AQ.Ab8RN6ExampleExample\r\nx-lain: 1", `AQ.${"a".repeat(300)}`]) {
    assert.ok(!KEY_FORMAT.test(bad), bad.slice(0, 20));
  }
});
