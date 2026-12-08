import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import fs from "node:fs";

// Modul memakai "server-only" + db; uji logika kripto lewat implementasi yang sama dengan membaca sumbernya.
const src = fs.readFileSync(new URL("./ai-vault.ts", import.meta.url), "utf8");

test("brankas memakai AES-256-GCM, kunci per pengguna (HKDF), AAD = user id", () => {
  assert.match(src, /aes-256-gcm/);
  assert.match(src, /hkdfSync\("sha256", secret, userId/);
  assert.match(src, /setAAD\(Buffer\.from\(userId\)\)/);
});

test("brankas nonaktif bila rahasia < 32 karakter", () => {
  assert.match(src, /\.length >= 32/);
});

test("kunci tidak pernah dikembalikan/di-log oleh modul status", () => {
  assert.doesNotMatch(src, /console\./);
  assert.doesNotMatch(src, /select[^"`]*ciphertext[^"`]*\)\s*\)\s*;?\s*\n\s*return \{ available/s);
});

// Implementasi referensi identik untuk memverifikasi sifat kripto (round trip, isolasi pengguna, deteksi manipulasi).
const derive = (u: string, s: string) => Buffer.from(hkdfSync("sha256", s, u, "sft-ai-key-v1", 32));
function enc(p: string, u: string, s: string) {
  const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", derive(u, s), iv); c.setAAD(Buffer.from(u));
  const ct = Buffer.concat([c.update(p, "utf8"), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), ct]).toString("base64");
}
function dec(b: string, u: string, s: string) {
  const r = Buffer.from(b, "base64"); const d = createDecipheriv("aes-256-gcm", derive(u, s), r.subarray(1, 13)); d.setAAD(Buffer.from(u)); d.setAuthTag(r.subarray(13, 29));
  return Buffer.concat([d.update(r.subarray(29)), d.final()]).toString("utf8");
}
const S = "x".repeat(40);
test("round trip, isolasi antar pengguna, dan deteksi manipulasi", () => {
  const key = "AIzaSyExampleExampleExample_12345";
  const b = enc(key, "user-a", S);
  assert.ok(!b.includes(key));
  assert.equal(dec(b, "user-a", S), key);
  assert.throws(() => dec(b, "user-b", S));
  assert.throws(() => dec(b, "user-a", "y".repeat(40)));
  const raw = Buffer.from(b, "base64"); raw[raw.length - 1] ^= 1;
  assert.throws(() => dec(raw.toString("base64"), "user-a", S));
});

test("x-ai-byok: required tidak pernah jatuh ke GEMINI_API_KEY server", () => {
  // konfigurasi berkunci kosong (bukan null) menghentikan cadangan `cfg ?? env` di klien Gemini
  assert.match(src, /!own && req\.headers\.get\("x-ai-byok"\) === "required"\) return \{ key: "",/);
  const gemini = fs.readFileSync(new URL("../lib/ai/gemini.ts", import.meta.url), "utf8");
  assert.match(gemini, /cfg \?\? \(process\.env\.GEMINI_API_KEY/);
});
