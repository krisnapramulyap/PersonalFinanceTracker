import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { withOwner } from "./db";
import { createSession } from "./auth";

/** Klien publik terdaftar. redirect_uri harus PERSIS sama dengan salah satu yang diizinkan (env OAUTH_REDIRECT_URIS, dipisah koma). */
export const CLIENT_ID = "smart-finance-ios";
const DEFAULT_REDIRECTS = ["smartfinancetracker://oauth/callback"];
export const CODE_TTL_SEC = 120;

export function allowedRedirects(): string[] {
  const env = (process.env.OAUTH_REDIRECT_URIS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return env.length ? env : DEFAULT_REDIRECTS;
}
export const redirectAllowed = (uri: string) => allowedRedirects().includes(uri);

const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
/** PKCE S256: base64url(SHA-256(code_verifier)). */
export const pkceChallenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

export async function issueCode(userId: string, p: { redirectUri: string; codeChallenge: string; label?: string | null }): Promise<string> {
  const code = randomBytes(32).toString("base64url");
  await withOwner(async (q) => {
    await q("delete from oauth_codes where expires_at < now() - interval '1 hour'");
    await q(
      `insert into oauth_codes (code_hash, user_id, client_id, redirect_uri, code_challenge, label, expires_at)
       values ($1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7))`,
      [sha256hex(code), userId, CLIENT_ID, p.redirectUri, p.codeChallenge, p.label?.slice(0, 80) ?? null, CODE_TTL_SEC]);
  });
  return code;
}

export type ExchangeResult =
  | { ok: true; token: string; expires: Date; refreshToken: string; refreshExpires: Date }
  | { ok: false; error: "invalid_grant" };

/** Tukar kode + code_verifier dengan sesi perangkat. Kode sekali pakai: ditandai terpakai SEBELUM verifikasi lain, jadi percobaan salah pun menghanguskannya. */
export async function exchangeCode(p: { code: string; verifier: string; redirectUri: string; clientId: string }, userAgent: string | null): Promise<ExchangeResult> {
  const row = await withOwner(async (q) => {
    const [r] = await q<{ user_id: string; client_id: string; redirect_uri: string; code_challenge: string; label: string | null }>(
      `update oauth_codes set used_at = now()
        where code_hash = $1 and used_at is null and expires_at > now()
        returning user_id, client_id, redirect_uri, code_challenge, label`, [sha256hex(p.code)]);
    return r ?? null;
  });
  if (!row) return { ok: false, error: "invalid_grant" };
  const a = Buffer.from(pkceChallenge(p.verifier));
  const b = Buffer.from(row.code_challenge);
  const good = a.length === b.length && timingSafeEqual(a, b) && row.redirect_uri === p.redirectUri && row.client_id === p.clientId;
  if (!good) return { ok: false, error: "invalid_grant" };
  const s = await createSession(row.user_id, userAgent, "token", row.label ?? "iOS");
  return { ok: true, token: s.token, expires: s.expires, refreshToken: s.refreshToken!, refreshExpires: s.refreshExpires! };
}
