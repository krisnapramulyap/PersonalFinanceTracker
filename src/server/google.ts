import "server-only";
import { cookies } from "next/headers";
import { decodeJwtPayload, pkceChallenge, randomToken, verifyClaims, type Verified } from "@/lib/oauth";
import { appUrl } from "./app-url";
import { withOwner } from "./db";

// Endpoint dapat diganti lewat env hanya untuk pengujian dengan server Google tiruan.
const AUTH_URL = () => process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
export const OAUTH_COOKIE = "sft_oauth";

export function googleEnabled(): boolean {
  return !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && process.env.VERCEL_ENV !== "preview";
}
export const redirectUri = () => `${appUrl()}/api/auth/google/callback`;

/** Menyiapkan state/nonce/PKCE (disimpan di cookie httpOnly 10 menit) dan mengembalikan URL tujuan ke Google. */
export async function startGoogle(next: string): Promise<string> {
  const state = randomToken(), nonce = randomToken(), verifier = randomToken(48);
  (await cookies()).set(OAUTH_COOKIE, JSON.stringify({ state, nonce, verifier, next }), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth/google", maxAge: 600,
  });
  const u = new URL(AUTH_URL());
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code",
    scope: "openid email profile", state, nonce, code_challenge: pkceChallenge(verifier), code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return u.toString();
}

/** Menukar kode dengan token lalu memvalidasi id_token. Melempar Error berpesan aman bila gagal. */
export async function finishGoogle(code: string, state: string): Promise<{ who: Verified; next: string }> {
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.set(OAUTH_COOKIE, "", { path: "/api/auth/google", maxAge: 0 });
  let saved: { state: string; nonce: string; verifier: string; next: string };
  try { saved = JSON.parse(raw ?? ""); } catch { throw new Error("Sesi login Google tidak ditemukan. Coba lagi."); }
  if (!saved.state || saved.state !== state) throw new Error("Permintaan login tidak valid (state).");

  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(), grant_type: "authorization_code", code_verifier: saved.verifier,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { id_token?: string };
  if (!res.ok || !json.id_token) throw new Error("Google menolak permintaan masuk.");
  return { who: verifyClaims(decodeJwtPayload(json.id_token), { clientId: process.env.GOOGLE_CLIENT_ID!, nonce: saved.nonce }), next: saved.next };
}

/** Client ID OAuth jenis "iOS" (bukan rahasia). Kosong = aplikasi iPhone tidak menampilkan tombol Google. */
export function googleIosClientId(): string | null {
  const id = process.env.GOOGLE_IOS_CLIENT_ID?.trim();
  return id && process.env.VERCEL_ENV !== "preview" ? id : null;
}

/** Alamat balik klien iOS Google: client ID dibalik (`com.googleusercontent.apps.xxx:/oauth2redirect`). */
export const iosRedirectUri = (clientId: string) => `${clientId.split(".").reverse().join(".")}:/oauth2redirect`;

/** Menukar kode dari aplikasi iOS langsung ke Google (klien publik: PKCE, tanpa secret) lalu memvalidasi id_token. */
export async function exchangeIosCode(clientId: string, code: string, verifier: string, nonce: string): Promise<Verified> {
  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: clientId, redirect_uri: iosRedirectUri(clientId), grant_type: "authorization_code", code_verifier: verifier }),
  });
  const json = (await res.json().catch(() => ({}))) as { id_token?: string };
  if (!res.ok || !json.id_token) throw new Error("Google menolak permintaan masuk.");
  return verifyClaims(decodeJwtPayload(json.id_token), { clientId, nonce });
}

/**
 * Satu pintu untuk tiga kasus:
 *  1. identitas Google sudah tertaut → pakai akunnya;
 *  2. email Google (terverifikasi) cocok dengan akun yang ada → tautkan;
 *  3. belum ada akun → daftar otomatis dengan akun Google (tanpa kata sandi).
 */
export function userForGoogle(who: Verified): Promise<string> {
  return withOwner(async (q) => {
    const byId = await q<{ user_id: string }>("select user_id from user_identities where provider = 'google' and subject = $1", [who.sub]);
    if (byId[0]) return byId[0].user_id;

    const byEmail = await q<{ id: string }>("select id from users where lower(email) = $1", [who.email]);
    let id = byEmail[0]?.id;
    if (!id) {
      const [u] = await q<{ id: string }>("insert into users (email, password_hash) values ($1, null) returning id", [who.email]);
      id = u.id;
      await q("update profiles set full_name = $2 where id = $1", [id, who.name ?? who.email.split("@")[0]]);
    }
    await q(
      "insert into user_identities (provider, subject, user_id, email) values ('google', $1, $2, $3) on conflict do nothing",
      [who.sub, id, who.email]);
    return id;
  });
}
