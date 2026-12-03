import { createHash, randomBytes } from "node:crypto";

/** Fungsi murni untuk OAuth/OIDC Google (teruji unit; tidak mengakses jaringan). */

export const b64url = (b: Buffer) => b.toString("base64url");
export const randomToken = (bytes = 32) => b64url(randomBytes(bytes));
export const pkceChallenge = (verifier: string) => b64url(createHash("sha256").update(verifier).digest());

export interface IdClaims {
  iss?: string; aud?: string | string[]; sub?: string; email?: string; email_verified?: boolean | string;
  name?: string; nonce?: string; exp?: number;
}

/** Membaca payload JWT (TANPA verifikasi tanda tangan: token diterima langsung dari endpoint token Google lewat TLS). */
export function decodeJwtPayload(jwt: string): IdClaims {
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("id_token tidak valid");
  return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as IdClaims;
}

export interface Verified { sub: string; email: string; name: string | null }

/** Memeriksa klaim wajib OIDC: penerbit, audiens, kedaluwarsa, nonce, dan email terverifikasi. */
export function verifyClaims(c: IdClaims, opts: { clientId: string; nonce: string; now?: number }): Verified {
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") throw new Error("Penerbit token tidak dikenal.");
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(opts.clientId)) throw new Error("Audiens token tidak cocok.");
  if (!c.exp || c.exp < now - 30) throw new Error("Token sudah kedaluwarsa.");
  if (!c.nonce || c.nonce !== opts.nonce) throw new Error("Nonce tidak cocok.");
  if (!c.sub) throw new Error("Token tanpa subject.");
  if (!c.email || !(c.email_verified === true || c.email_verified === "true")) throw new Error("Email Google belum terverifikasi.");
  return { sub: c.sub, email: c.email.trim().toLowerCase(), name: c.name?.trim().slice(0, 100) || null };
}

/** Hanya path internal yang boleh dijadikan tujuan setelah login (cegah open redirect). */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}
