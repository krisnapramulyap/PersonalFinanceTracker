import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/server/auth";
import { assertSameOrigin, body, errorResponse, HttpError } from "@/server/http";
import { CLIENT_ID, issueCode, redirectAllowed } from "@/server/oauth";

export const runtime = "nodejs";

const Schema = z.object({
  client_id: z.literal(CLIENT_ID),
  redirect_uri: z.string().max(500),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "code_challenge tidak valid."),
  code_challenge_method: z.literal("S256"),
  state: z.string().max(500).optional(),
  decision: z.enum(["allow", "deny"]).default("allow"),
  label: z.string().trim().max(80).optional(),
});

/** Persetujuan pengguna yang sedang masuk (cookie) → URL pengalihan berisi kode sekali pakai. Hanya dari halaman aplikasi (origin wajib sama). */
export async function POST(req: Request) {
  try {
    if (!req.headers.get("origin")) throw new HttpError(403, "Permintaan ditolak.");
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Silakan masuk terlebih dahulu.");
    const d = await body(req, Schema);
    if (!redirectAllowed(d.redirect_uri)) throw new HttpError(400, "redirect_uri tidak diizinkan.");
    const u = new URL(d.redirect_uri);
    if (d.state) u.searchParams.set("state", d.state);
    if (d.decision === "deny") u.searchParams.set("error", "access_denied");
    else u.searchParams.set("code", await issueCode(user.id, { redirectUri: d.redirect_uri, codeChallenge: d.code_challenge, label: d.label }));
    return NextResponse.json({ redirect_url: u.toString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return await errorResponse(e); }
}
