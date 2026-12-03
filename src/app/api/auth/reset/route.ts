import { NextResponse } from "next/server";
import { z } from "zod";
import { createHash } from "node:crypto";
import { hashPassword, recordAttempt, tooManyAttempts } from "@/server/auth";
import { withOwner } from "@/server/db";
import { assertSameOrigin, body, errorResponse, HttpError } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(200),
});

/** Cek tanpa efek samping apakah token masih berlaku (agar halaman bisa menolak tautan lama sejak dibuka). */
export async function GET(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("token") ?? "";
    if (token.length < 20 || token.length > 200) return NextResponse.json({ valid: false });
    const rows = await withOwner((q) => q("select 1 from password_reset_tokens where token_hash = $1 and used_at is null and expires_at > now()",
      [createHash("sha256").update(token).digest("hex")]));
    return NextResponse.json({ valid: rows.length > 0 });
  } catch (e) {
    return await errorResponse(e);
  }
}

/** Menetapkan kata sandi baru dengan token reset. Token sekali pakai; seluruh sesi lama akun dicabut. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { token, password } = await body(req, Schema);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const key = `reset-ip|${ip}`;
    if (await tooManyAttempts(key, 20, 60)) throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi nanti.");
    await recordAttempt(key);

    const hash = await hashPassword(password);
    const ok = await withOwner(async (q) => {
      // klaim atomik: hanya satu permintaan yang bisa memakai token ini
      const used = await q<{ user_id: string }>(
        `update password_reset_tokens set used_at = now()
          where token_hash = $1 and used_at is null and expires_at > now() returning user_id`,
        [createHash("sha256").update(token).digest("hex")]);
      if (!used[0]) return false;
      const uid = used[0].user_id;
      await q("update users set password_hash = $2 where id = $1", [uid, hash]);
      await q("delete from sessions where user_id = $1", [uid]);
      await q("delete from password_reset_tokens where user_id = $1", [uid]);
      await q("delete from auth_attempts where key like 'login|' || (select lower(email) from users where id = $1) || '|%'", [uid]);
      return true;
    });
    if (!ok) throw new HttpError(400, "Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.", "token_invalid");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return await errorResponse(e);
  }
}
