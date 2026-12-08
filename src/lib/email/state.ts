import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** `state` OAuth bertanda tangan yang mengikat izin Gmail ke satu akun, tanpa perlu disimpan di server. */
const sign = (secret: string, s: string) => createHmac("sha256", secret).update(s).digest("base64url");

export function makeState(secret: string, userId: string, now = Date.now()): { state: string; verifier: string } {
  const nonce = randomBytes(16).toString("base64url");
  const data = Buffer.from(JSON.stringify({ u: userId, n: nonce, e: now + 600_000 })).toString("base64url");
  return { state: `${data}.${sign(secret, "state:" + data)}`, verifier: sign(secret, "pkce:" + nonce) };
}

/** Verifier PKCE bila state asli, belum kedaluwarsa, dan milik akun ini; selain itu null. */
export function readState(secret: string, state: string, userId: string, now = Date.now()): string | null {
  const [data, mac] = state.split(".");
  if (!data || !mac) return null;
  const expected = Buffer.from(sign(secret, "state:" + data)), given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const v = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as { u: string; n: string; e: number };
  return v.u === userId && v.e > now ? sign(secret, "pkce:" + v.n) : null;
}
