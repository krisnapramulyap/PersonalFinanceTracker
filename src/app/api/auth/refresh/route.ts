import { NextResponse } from "next/server";
import { z } from "zod";
import { refreshDeviceSession } from "@/server/auth";
import { body, errorResponse, HttpError } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({ refresh_token: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/, "Refresh token tidak valid.") });

/** Tukar refresh token (klien native) dengan token akses baru. Refresh token dirotasi: yang lama langsung hangus. */
export async function POST(req: Request) {
  try {
    const { refresh_token } = await body(req, Schema);
    const out = await refreshDeviceSession(refresh_token);
    if (out === "reuse") throw new HttpError(401, "Refresh token sudah dipakai. Sesi dicabut, silakan masuk kembali.", "refresh_reuse");
    if (!out) throw new HttpError(401, "Refresh token tidak valid atau kedaluwarsa. Silakan masuk kembali.", "refresh_invalid");
    return NextResponse.json(
      { token: out.token, token_type: "Bearer", expires_at: out.expires.toISOString(), refresh_token: out.refreshToken, refresh_expires_at: out.refreshExpires.toISOString() },
      { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return await errorResponse(e); }
}
