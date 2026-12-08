import { NextResponse } from "next/server";
import { getSessionUser, listSessions, revokeOtherSessions } from "@/server/auth";
import { assertSameOrigin, errorResponse } from "@/server/http";

export const runtime = "nodejs";

/** Daftar sesi/perangkat aktif milik akun yang login (tanpa token/hash). */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json({ sessions: await listSessions(user.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return await errorResponse(e); }
}

/** Keluar dari semua perangkat lain (sesi ini dipertahankan). */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json({ revoked: await revokeOtherSessions(user.id) });
  } catch (e) { return await errorResponse(e); }
}
