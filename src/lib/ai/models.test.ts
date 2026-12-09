import test from "node:test";
import assert from "node:assert/strict";
import { aiErrorMessage, pickFallbackModel, usableModels } from "./models";

const m = (name: string, methods = ["generateContent"]) => ({ name: `models/${name}`, supportedGenerationMethods: methods });

test("hanya model teks yang bisa generateContent", () => {
  const out = usableModels([m("gemini-3.5-flash"), m("gemini-2.5-flash-image"), m("gemini-embedding-001", ["embedContent"]), m("gemini-live-2.5-flash"), m("bukan-gemini")]);
  assert.deepEqual(out, ["gemini-3.5-flash"]);
  assert.deepEqual(usableModels(undefined), []);
});

test("pengganti: versi terbaru, flash didahulukan, model yang gagal dilewati", () => {
  assert.equal(pickFallbackModel(["gemini-2.5-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.5-pro"], "gemini-2.5-flash"), "gemini-3.5-flash");
  assert.equal(pickFallbackModel(["gemini-2.5-flash"], "gemini-2.5-flash"), null);
  assert.equal(pickFallbackModel([], "x"), null);
});

test("pesan galat menyebut alasan tanpa membocorkan apa pun", () => {
  assert.match(aiErrorMessage(403), /ditolak/);
  assert.match(aiErrorMessage(429), /Kuota/);
  assert.match(aiErrorMessage(404), /model/i);
  assert.match(aiErrorMessage(0), /tidak bisa dihubungi/);
});
