import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, recordAttempt, tooManyAttempts } from "@/server/auth";
import { body, errorResponse, HttpError } from "@/server/http";
import { exchangeIosCode, googleIosClientId, userForGoogle } from "@/server/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Schema = z.object({
  code: z.string().min(1).max(2000),
  code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/, "code_verifier tidak valid."),
  nonce: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/, "nonce tidak valid."),
  device_name: z.string().trim().max(80).optional(),
});

/** Login Google dari aplikasi iOS tanpa halaman web: kode dari Google ditukar server menjadi sesi perangkat. */
export async function POST(req: Request) {
  try {
    const clientId = googleIosClientId();
    if (!clientId) throw new HttpError(404, "Masuk dengan Google belum diaktifkan.");
    const d = await body(req, Schema);
    const key = `google-ios|${req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"}`;
    if (await tooManyAttempts(key)) throw new HttpError(429, "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.");
    let who;
    try { who = await exchangeIosCode(clientId, d.code, d.code_verifier, d.nonce); }
    catch (e) {
      console.error("[google-ios]", (e as Error).message);
      await recordAttempt(key);
      throw new HttpError(401, "Masuk dengan Google gagal. Coba lagi.");
    }
    const userId = await userForGoogle(who);
    const { token, expires, refreshToken, refreshExpires } = await createSession(userId, req.headers.get("user-agent"), "token", d.device_name);
    return NextResponse.json(
      { token, token_type: "Bearer", expires_at: expires.toISOString(), refresh_token: refreshToken, refresh_expires_at: refreshExpires?.toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return await errorResponse(e);
  }
}
