import { NextResponse } from "next/server";
import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
import { recordAttempt, tooManyAttempts } from "@/server/auth";
import { appUrl } from "@/server/app-url";
import { withOwner } from "@/server/db";
import { assertSameOrigin, body, errorResponse, HttpError } from "@/server/http";
import { getLocale } from "@/i18n/server";
import { resetEmail, sendMail } from "@/server/mailer";

export const runtime = "nodejs";

const Schema = z.object({ email: z.string().trim().toLowerCase().max(254) });
const OK = { ok: true, message: "Jika email terdaftar, tautan untuk mengatur ulang kata sandi telah dikirim." };

/** Minta tautan reset. Jawaban SELALU sama agar tidak bisa dipakai menebak email yang terdaftar. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { email } = await body(req, Schema);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const kEmail = `forgot|${email}`, kIp = `forgot-ip|${ip}`;
    if ((await tooManyAttempts(kEmail, 5, 60)) || (await tooManyAttempts(kIp, 20, 60))) throw new HttpError(429, "Terlalu banyak permintaan. Coba lagi dalam 1 jam.");
    await recordAttempt(kEmail); await recordAttempt(kIp);

    const token = await withOwner(async (q) => {
      const u = (await q<{ id: string }>("select id from users where lower(email) = $1", [email]))[0];
      if (!u) return null;
      const t = randomBytes(32).toString("base64url");
      await q("delete from password_reset_tokens where user_id = $1", [u.id]); // hanya tautan terbaru yang berlaku
      await q("insert into password_reset_tokens (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')",
        [createHash("sha256").update(t).digest("hex"), u.id]);
      return t;
    });
    if (token) await sendMail(resetEmail(email, `${appUrl()}/reset-password?token=${token}`, await getLocale())).catch((e) => console.error("[forgot]", e));
    return NextResponse.json(OK);
  } catch (e) {
    return await errorResponse(e);
  }
}
