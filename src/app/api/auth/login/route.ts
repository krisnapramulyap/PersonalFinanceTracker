import { NextResponse } from "next/server";
import { syncLocaleAfterAuth } from "@/i18n/server";
import { z } from "zod";
import { clearAttempts, createSession, recordAttempt, tooManyAttempts, verifyPassword } from "@/server/auth";
import { withOwner } from "@/server/db";
import { assertSameOrigin, body, errorResponse, HttpError } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().trim().toLowerCase().max(254),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { email, password } = await body(req, Schema);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const key = `login|${email}|${ip}`;
    if (await tooManyAttempts(key)) throw new HttpError(429, "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.");

    const rows = await withOwner((q) => q<{ id: string; password_hash: string; name: string | null }>(
      `select u.id, u.password_hash, p.full_name as name from users u left join profiles p on p.id = u.id where lower(u.email) = $1`, [email]));
    const u = rows[0];
    const ok = await verifyPassword(password, u?.password_hash ?? null);
    if (!u || !ok) {
      await recordAttempt(key);
      throw new HttpError(401, "Email atau kata sandi salah.");
    }
    await clearAttempts(key);
    await createSession(u.id, req.headers.get("user-agent"));
    await syncLocaleAfterAuth(u.id);
    return NextResponse.json({ id: u.id, email, name: u.name ?? email.split("@")[0] });
  } catch (e) {
    return await errorResponse(e);
  }
}
