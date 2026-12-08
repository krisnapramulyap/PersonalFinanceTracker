import { NextResponse } from "next/server";
import { syncLocaleAfterAuth } from "@/i18n/server";
import { z } from "zod";
import { createSession, hashPassword, recordAttempt, tooManyAttempts } from "@/server/auth";
import { withOwner } from "@/server/db";
import { assertSameOrigin, body, errorResponse, HttpError } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(100),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Email tidak valid")),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(200),
  /** Aplikasi iOS: hanya buat akun; sesinya diambil lewat /api/auth/token agar tidak ada sesi web yatim. */
  no_session: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { name, email, password, no_session } = await body(req, Schema);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const key = `register|${ip}`;
    if (await tooManyAttempts(key, 10, 60)) throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi nanti.");
    await recordAttempt(key);

    const hash = await hashPassword(password);
    const user = await withOwner(async (q) => {
      const dup = await q("select 1 from users where lower(email) = $1", [email]);
      if (dup.length) throw new HttpError(409, "Email sudah terdaftar. Silakan masuk.");
      const [u] = await q<{ id: string }>("insert into users (email, password_hash) values ($1, $2) returning id", [email, hash]);
      await q("update profiles set full_name = $2 where id = $1", [u.id, name]);
      return u;
    });
    if (!no_session) {
      await createSession(user.id, req.headers.get("user-agent"));
      await syncLocaleAfterAuth(user.id);
    }
    return NextResponse.json({ id: user.id, email, name });
  } catch (e) {
    return await errorResponse(e);
  }
}
