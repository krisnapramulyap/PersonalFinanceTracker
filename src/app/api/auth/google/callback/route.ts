import { NextResponse } from "next/server";
import { syncLocaleAfterAuth } from "@/i18n/server";
import { appUrl } from "@/server/app-url";
import { safeNext } from "@/lib/oauth";
import { createSession } from "@/server/auth";
import { withOwner } from "@/server/db";
import { finishGoogle, googleEnabled } from "@/server/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (req: Request, code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, appUrl()));

/**
 * Callback login Google. Satu pintu untuk tiga kasus:
 *  1. identitas Google sudah tertaut → masuk;
 *  2. email Google (terverifikasi) cocok dengan akun yang ada → tautkan, lalu masuk;
 *  3. belum ada akun → daftar otomatis dengan akun Google (tanpa kata sandi).
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  if (!googleEnabled()) return fail(req, "google_off");
  if (sp.get("error")) return fail(req, "google_denied");
  const code = sp.get("code"), state = sp.get("state");
  if (!code || !state) return fail(req, "google_failed");

  let result;
  try { result = await finishGoogle(code, state); } catch (e) { console.error("[google]", (e as Error).message); return fail(req, "google_failed"); }
  const { who, next } = result;

  const userId = await withOwner(async (q) => {
    const byId = await q<{ user_id: string }>("select user_id from user_identities where provider = 'google' and subject = $1", [who.sub]);
    if (byId[0]) return byId[0].user_id;

    const byEmail = await q<{ id: string }>("select id from users where lower(email) = $1", [who.email]);
    let id = byEmail[0]?.id;
    if (!id) {
      const [u] = await q<{ id: string }>("insert into users (email, password_hash) values ($1, null) returning id", [who.email]);
      id = u.id;
      await q("update profiles set full_name = $2 where id = $1", [id, who.name ?? who.email.split("@")[0]]);
    }
    await q(
      "insert into user_identities (provider, subject, user_id, email) values ('google', $1, $2, $3) on conflict do nothing",
      [who.sub, id, who.email]);
    return id;
  });

  await createSession(userId, req.headers.get("user-agent"));
  await syncLocaleAfterAuth(userId);
  return NextResponse.redirect(new URL(safeNext(next), appUrl()));
}
