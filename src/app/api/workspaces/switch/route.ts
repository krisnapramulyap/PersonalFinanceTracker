import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse, HttpError } from "@/server/http";
import { householdUser } from "@/server/household";
import { setActiveWorkspace } from "@/server/auth";

export const runtime = "nodejs";

const Switch = z.object({ id: z.uuid() });

/** Ganti ruang aktif tanpa logout. Hanya ruang yang sah untuk akun ini. */
export async function POST(req: Request) {
  try {
    const user = await householdUser(req);
    const b = await body(req, Switch);
    const target = await setActiveWorkspace(user.id, b.id);
    if (!target) throw new HttpError(404, "Ruang tidak ditemukan.");
    return NextResponse.json({ active: target });
  } catch (e) { return await errorResponse(e); }
}
