import assert from "node:assert/strict";
import { test } from "node:test";
import { decryptKey, encryptKey, GEMINI_KEY_RE } from "./ai-crypto";

const KEY = "AIzaSyA-1234567890abcdefghijklmnopqrstuv";
test("enkripsi kunci: bolak-balik, tidak memuat kunci asli, acak tiap kali", () => {
  const a = encryptKey(KEY, "rahasia-server"), b = encryptKey(KEY, "rahasia-server");
  assert.notEqual(a, b);
  assert.ok(!a.includes(KEY) && !a.includes("AIza"));
  assert.equal(decryptKey(a, "rahasia-server"), KEY);
});
test("enkripsi kunci: rahasia berganti atau data rusak = null (bukan error)", () => {
  const a = encryptKey(KEY, "rahasia-server");
  assert.equal(decryptKey(a, "rahasia-lain"), null);
  assert.equal(decryptKey("bukan.data.valid", "rahasia-server"), null);
  assert.equal(decryptKey(a.slice(0, -3) + "AAA", "rahasia-server"), null);
});
test("format kunci Gemini", () => {
  assert.ok(GEMINI_KEY_RE.test(KEY));
  for (const bad of ["", "sk-abc", "AIza", "AIza short", KEY + " ", "xAIza" + "a".repeat(35)]) assert.ok(!GEMINI_KEY_RE.test(bad), bad);
});
