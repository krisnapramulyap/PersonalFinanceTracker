import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdUser } from "@/server/household";
import { createWorkspace, workspaceState } from "@/server/workspaces";

export const runtime = "nodejs";

const Create = z.object({ name: z.string().trim().min(1, "Nama ruang wajib diisi.").max(60, "Nama ruang maksimal 60 karakter."), kind: z.enum(["shared", "business"]) });

/** Ruang yang bisa dipakai akun ini + ruang aktif. */
export async function GET(req: Request) {
  try { return NextResponse.json(await workspaceState(await householdUser(req))); } catch (e) { return await errorResponse(e); }
}

/** Buat ruang baru. */
export async function POST(req: Request) {
  try {
    const user = await householdUser(req);
    const b = await body(req, Create);
    const created = await createWorkspace(user, b.name, b.kind);
    return NextResponse.json({ created, ...(await workspaceState(user)) }, { status: 201 });
  } catch (e) { return await errorResponse(e); }
}
