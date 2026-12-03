import { NextResponse } from "next/server";
import { appUrl } from "@/server/app-url";
import { safeNext } from "@/lib/oauth";
import { googleEnabled, startGoogle } from "@/server/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Memulai login Google: mengalihkan browser ke halaman persetujuan Google. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!googleEnabled()) return NextResponse.redirect(new URL("/login?error=google_off", appUrl()));
  const target = await startGoogle(safeNext(url.searchParams.get("next")));
  return NextResponse.redirect(target);
}
