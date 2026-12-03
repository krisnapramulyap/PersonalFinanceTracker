import { NextResponse } from "next/server";
import { destroySession } from "@/server/auth";
import { assertSameOrigin, errorResponse } from "@/server/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return await errorResponse(e);
  }
}
