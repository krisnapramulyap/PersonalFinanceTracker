import { NextResponse } from "next/server";
import { syncLocaleAfterAuth } from "@/i18n/server";
import { appUrl } from "@/server/app-url";
import { safeNext } from "@/lib/oauth";
import { createSession } from "@/server/auth";
import { finishGoogle, googleEnabled, userForGoogle } from "@/server/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (req: Request, code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, appUrl()));

/** Callback login Google di web (pencocokan akun: lihat `userForGoogle`). */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  if (!googleEnabled()) return fail(req, "google_off");
  if (sp.get("error")) return fail(req, "google_denied");
  const code = sp.get("code"), state = sp.get("state");
  if (!code || !state) return fail(req, "google_failed");

  let result;
  try { result = await finishGoogle(code, state); } catch (e) { console.error("[google]", (e as Error).message); return fail(req, "google_failed"); }
  const { who, next } = result;

  const userId = await userForGoogle(who);

  await createSession(userId, req.headers.get("user-agent"));
  await syncLocaleAfterAuth(userId);
  return NextResponse.redirect(new URL(safeNext(next), appUrl()));
}
