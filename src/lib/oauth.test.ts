import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeJwtPayload, pkceChallenge, safeNext, verifyClaims } from "./oauth";

const jwt = (p: object) => `x.${Buffer.from(JSON.stringify(p)).toString("base64url")}.y`;
const good = { iss: "https://accounts.google.com", aud: "cid", sub: "123", email: "A@Mail.com", email_verified: true, name: "Ani", nonce: "n1", exp: 2_000_000_000 };
const opts = { clientId: "cid", nonce: "n1", now: 1_900_000_000_000 };

test("PKCE: contoh dari RFC 7636", () => {
  assert.equal(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});
test("klaim valid → email di-lowercase", () => {
  const v = verifyClaims(decodeJwtPayload(jwt(good)), opts);
  assert.deepEqual(v, { sub: "123", email: "a@mail.com", name: "Ani" });
});
test("menolak: penerbit, audiens, nonce, kedaluwarsa, email belum terverifikasi", () => {
  assert.throws(() => verifyClaims({ ...good, iss: "https://evil.com" }, opts), /Penerbit/);
  assert.throws(() => verifyClaims({ ...good, aud: "lain" }, opts), /Audiens/);
  assert.throws(() => verifyClaims({ ...good, nonce: "x" }, opts), /Nonce/);
  assert.throws(() => verifyClaims({ ...good, exp: 1_000 }, opts), /kedaluwarsa/);
  assert.throws(() => verifyClaims({ ...good, email_verified: false }, opts), /terverifikasi/);
  assert.throws(() => verifyClaims({ ...good, email: undefined }, opts), /terverifikasi/);
});
test("aud berupa array diterima; email_verified string 'true' diterima", () => {
  assert.ok(verifyClaims({ ...good, aud: ["a", "cid"], email_verified: "true" }, opts));
});
test("safeNext hanya path internal", () => {
  assert.equal(safeNext("/laporan"), "/laporan");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "", null, undefined]) assert.equal(safeNext(bad as string), "/dashboard");
});
