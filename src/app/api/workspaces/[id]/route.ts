import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdUser } from "@/server/household";
import { deleteWorkspace, renameWorkspace, workspaceState } from "@/server/workspaces";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
const Id = z.uuid();
const Rename = z.object({ name: z.string().trim().min(1, "Nama ruang wajib diisi.").max(60, "Nama ruang maksimal 60 karakter.") });
const Del = z.object({ confirm: z.string().max(100) });

/** Ganti nama ruang (pemilik). */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const user = await householdUser(req);
    const id = Id.parse((await params).id);
    await renameWorkspace(user, id, (await body(req, Rename)).name);
    return NextResponse.json(await workspaceState(user));
  } catch (e) { return await errorResponse(e); }
}

/** Hapus ruang dan seluruh datanya (pemilik; harus mengetik nama ruang). */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const user = await householdUser(req);
    const id = Id.parse((await params).id);
    await deleteWorkspace(user, id, (await body(req, Del)).confirm);
    return NextResponse.json({ ok: true });
  } catch (e) { return await errorResponse(e); }
}
