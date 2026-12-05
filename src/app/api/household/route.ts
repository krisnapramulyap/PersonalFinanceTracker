import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdState, householdUser, invitePartner, leaveHousehold, respondInvite, setPermissions } from "@/server/household";
import { AREAS, normalizePermissions } from "@/lib/permissions";

export const runtime = "nodejs";

const Perms = z.object(Object.fromEntries(AREAS.map((a) => [a, z.enum(["edit", "view"])])) as Record<(typeof AREAS)[number], z.ZodEnum<{ edit: "edit"; view: "view" }>>).partial();
const Invite = z.object({ email: z.string().trim().toLowerCase().email("Email tidak valid.").max(200), permissions: Perms.optional() });
const Respond = z.discriminatedUnion("action", [z.object({ action: z.literal("accept") }), z.object({ action: z.literal("decline") }), z.object({ action: z.literal("permissions"), permissions: Perms })]);

export async function GET(req: Request) {
  try { return NextResponse.json(await householdState((await householdUser(req)).id)); } catch (e) { return await errorResponse(e); }
}
/** Undang pasangan (menunggu persetujuan). */
export async function POST(req: Request) {
  try {
    const user = await householdUser(req);
    const b = await body(req, Invite);
    await invitePartner(user, b.email, normalizePermissions(b.permissions));
    return NextResponse.json(await householdState(user.id));
  } catch (e) { return await errorResponse(e); }
}
/** Pasangan yang diundang menyetujui atau menolak. */
export async function PATCH(req: Request) {
  try {
    const user = await householdUser(req);
    const b = await body(req, Respond);
    if (b.action === "permissions") await setPermissions(user, normalizePermissions(b.permissions));
    else await respondInvite(user, b.action === "accept");
    return NextResponse.json(await householdState(user.id));
  } catch (e) { return await errorResponse(e); }
}
/** Putuskan akun gabungan / batalkan undangan / keluar. */
export async function DELETE(req: Request) {
  try {
    const user = await householdUser(req);
    await leaveHousehold(user);
    return NextResponse.json(await householdState(user.id));
  } catch (e) { return await errorResponse(e); }
}
