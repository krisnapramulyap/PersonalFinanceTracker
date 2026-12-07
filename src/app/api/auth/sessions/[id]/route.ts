import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, revokeSession } from "@/server/auth";
import { assertSameOrigin, errorResponse, HttpError } from "@/server/http";

export const runtime = "nodejs";

/** Cabut satu sesi/perangkat milik akun ini. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "ID sesi tidak valid.");
    if (!(await revokeSession(user.id, id))) throw new HttpError(404, "Sesi tidak ditemukan.");
    return NextResponse.json({ ok: true });
  } catch (e) { return await errorResponse(e); }
}
