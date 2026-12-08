import { NextResponse } from "next/server";
import { CLIENT_ID } from "@/server/oauth";

export const runtime = "nodejs";

/** Metadata OAuth (RFC 8414) agar klien native menemukan endpoint. */
export function GET(req: Request) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost";
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const base = `${proto}://${host}`;
  return NextResponse.json({
    issuer: base, authorization_endpoint: `${base}/oauth/authorize`, token_endpoint: `${base}/api/oauth/token`,
    response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"], client_id: CLIENT_ID,
  }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
