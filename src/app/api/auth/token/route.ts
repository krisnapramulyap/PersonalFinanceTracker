import { NextResponse } from "next/server";
import { z } from "zod";
import { clearAttempts, createSession, recordAttempt, tooManyAttempts, verifyPassword } from "@/server/auth";
import { withOwner } from "@/server/db";
import { body, errorResponse, HttpError } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().trim().toLowerCase().max(254),
  password: z.string().min(1).max(200),
  device_name: z.string().trim().max(80).optional(),
});

/**
 * Masuk untuk klien native (iOS): mengembalikan token sesi untuk header `Authorization: Bearer <token>`.
 * Tanpa cookie. Token akses berumur 1 jam; perbarui lewat POST /api/auth/refresh dengan `refresh_token` (dirotasi tiap pakai). Memakai pembatas percobaan yang sama dengan login web. Keluar: POST /api/auth/logout dengan token yang sama.
 */
export async function POST(req: Request) {
  try {
    const { email, password, device_name } = await body(req, Schema);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const key = `login|${email}|${ip}`;
    if (await tooManyAttempts(key)) throw new HttpError(429, "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.");
    const rows = await withOwner((q) => q<{ id: string; password_hash: string; name: string | null }>(
      `select u.id, u.password_hash, p.full_name as name from users u left join profiles p on p.id = u.id where lower(u.email) = $1 and not u.is_workspace`, [email]));
    const u = rows[0];
    const ok = await verifyPassword(password, u?.password_hash ?? null);
    if (!u || !ok) {
      await recordAttempt(key);
      throw new HttpError(401, "Email atau kata sandi salah.");
    }
    await clearAttempts(key);
    const { token, expires, refreshToken, refreshExpires } = await createSession(u.id, req.headers.get("user-agent"), "token", device_name);
    return NextResponse.json(
      { token, token_type: "Bearer", expires_at: expires.toISOString(), refresh_token: refreshToken, refresh_expires_at: refreshExpires?.toISOString(), user: { id: u.id, email, name: u.name ?? email.split("@")[0] } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return await errorResponse(e);
  }
}
