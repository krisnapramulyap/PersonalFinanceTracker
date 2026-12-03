import "server-only";
import { cookies } from "next/headers";
import { decodeJwtPayload, pkceChallenge, randomToken, verifyClaims, type Verified } from "@/lib/oauth";
import { appUrl } from "./app-url";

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
