import { NextResponse } from "next/server";
import { appUrl } from "@/server/app-url";
import { getSessionUser } from "@/server/auth";
import { HttpError, errorResponse, assertSameOrigin } from "@/server/http";
import { disconnectGmail, gmailEnabled, startGmail } from "@/server/gmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mulai menyambungkan Gmail: mengalihkan ke halaman persetujuan Google (scope baca-saja). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=%2Fkotak-masuk", appUrl()));
  if (user.household?.role === "member") return NextResponse.redirect(new URL("/kotak-masuk?gmail=denied", appUrl()));
  if (!gmailEnabled()) return NextResponse.redirect(new URL("/kotak-masuk?gmail=off", appUrl()));
  return NextResponse.redirect(await startGmail());
}

/** Putuskan Gmail: cabut izin di Google (upaya terbaik) dan hapus token tersimpan. */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Silakan masuk terlebih dahulu.");
    await disconnectGmail(user.dataId);
    return NextResponse.json({ ok: true });
  } catch (e) { return await errorResponse(e); }
}
