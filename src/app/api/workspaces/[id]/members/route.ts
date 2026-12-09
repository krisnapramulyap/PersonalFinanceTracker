import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdUser } from "@/server/household";
import { inviteMember, listMembers, removeMember, setMemberPermissions, setMemberRole } from "@/server/workspaces";
import { AREAS, normalizePermissions } from "@/lib/permissions";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
const Id = z.uuid();
const Perms = z.object(Object.fromEntries(AREAS.map((a) => [a, z.enum(["edit", "view"])])) as Record<(typeof AREAS)[number], z.ZodEnum<{ edit: "edit"; view: "view" }>>).partial();
const Invite = z.object({ email: z.string().trim().toLowerCase().email("Email tidak valid.").max(200), permissions: Perms.optional() });
const SetPerms = z.object({ memberId: z.uuid(), permissions: Perms });
const SetRole = z.object({ memberId: z.uuid(), role: z.enum(["admin", "member"]) });
const Remove = z.object({ memberId: z.uuid() });

export async function GET(req: Request, { params }: Ctx) {
  try { return NextResponse.json({ members: await listMembers(await householdUser(req), Id.parse((await params).id)) }); } catch (e) { return await errorResponse(e); }
}
/** Undang anggota (pemilik / admin). */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const user = await householdUser(req); const id = Id.parse((await params).id);
    const b = await body(req, Invite);
    await inviteMember(user, id, b.email, normalizePermissions(b.permissions));
    return NextResponse.json({ members: await listMembers(user, id) }, { status: 201 });
  } catch (e) { return await errorResponse(e); }
}
/** Ubah izin anggota (pemilik / admin). */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const user = await householdUser(req); const id = Id.parse((await params).id);
    const b = await body(req, SetPerms);
    await setMemberPermissions(user, id, b.memberId, normalizePermissions(b.permissions));
    return NextResponse.json({ members: await listMembers(user, id) });
  } catch (e) { return await errorResponse(e); }
}
/** Angkat anggota menjadi admin / turunkan admin (pemilik). */
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const user = await householdUser(req); const id = Id.parse((await params).id);
    const b = await body(req, SetRole);
    await setMemberRole(user, id, b.memberId, b.role);
    return NextResponse.json({ members: await listMembers(user, id) });
  } catch (e) { return await errorResponse(e); }
}
/** Keluarkan anggota / batalkan undangan (pemilik), atau keluar sendiri (memberId = akun sendiri). */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const user = await householdUser(req); const id = Id.parse((await params).id);
    const b = await body(req, Remove);
    await removeMember(user, id, b.memberId);
    return NextResponse.json({ ok: true });
  } catch (e) { return await errorResponse(e); }
}
