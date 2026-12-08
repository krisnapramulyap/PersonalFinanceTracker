import { NextResponse } from "next/server";
import { recordAttempt, refreshDeviceSession, tooManyAttempts } from "@/server/auth";
import { CLIENT_ID, exchangeCode } from "@/server/oauth";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store", Pragma: "no-cache" };
const oauthError = (error: string, status = 400, description?: string) =>
  NextResponse.json({ error, ...(description ? { error_description: description } : {}) }, { status, headers: NO_STORE });

async function params(req: Request): Promise<Record<string, string>> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    const j = await req.json().catch(() => ({}));
    return Object.fromEntries(Object.entries(j as Record<string, unknown>).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  }
  const f = await req.formData().catch(() => null);
  return f ? (Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>) : {};
}

/** Endpoint token OAuth 2.0 (RFC 6749 §4.1.3 + PKCE RFC 7636) untuk klien publik. Galat berformat OAuth. */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `oauth|${ip}`;
  if (await tooManyAttempts(key, 30, 15)) return oauthError("slow_down", 429);
  const p = await params(req);
  const tokenBody = (t: { token: string; expires: Date; refreshToken: string; refreshExpires: Date }) => NextResponse.json({
    access_token: t.token, token_type: "Bearer", expires_in: Math.max(1, Math.round((t.expires.getTime() - Date.now()) / 1000)),
    refresh_token: t.refreshToken, refresh_expires_at: t.refreshExpires.toISOString(),
  }, { headers: NO_STORE });

  if (p.grant_type === "authorization_code") {
    if (p.client_id !== CLIENT_ID) return oauthError("invalid_client", 401);
    if (!p.code || !p.code_verifier || !p.redirect_uri) return oauthError("invalid_request");
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(p.code_verifier)) return oauthError("invalid_grant");
    const r = await exchangeCode({ code: p.code, verifier: p.code_verifier, redirectUri: p.redirect_uri, clientId: p.client_id }, req.headers.get("user-agent"));
    if (!r.ok) { await recordAttempt(key); return oauthError("invalid_grant"); }
    return tokenBody(r);
  }
  if (p.grant_type === "refresh_token") {
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(p.refresh_token ?? "")) return oauthError("invalid_grant");
    const out = await refreshDeviceSession(p.refresh_token);
    if (!out || out === "reuse") { await recordAttempt(key); return oauthError("invalid_grant", 400, out === "reuse" ? "refresh token reuse detected; session revoked" : undefined); }
    return tokenBody({ token: out.token, expires: out.expires, refreshToken: out.refreshToken, refreshExpires: out.refreshExpires });
  }
  return oauthError("unsupported_grant_type");
}
