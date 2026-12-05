import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdState, householdUser, invitePartner, leaveHousehold, respondInvite } from "@/server/household";

export const runtime = "nodejs";

const Invite = z.object({ email: z.string().trim().toLowerCase().email("Email tidak valid.").max(200) });
const Respond = z.object({ action: z.enum(["accept", "decline"]) });

export async function GET(req: Request) {
  try { return NextResponse.json(await householdState((await householdUser(req)).id)); } catch (e) { return await errorResponse(e); }
}
/** Undang pasangan (menunggu persetujuan). */
export async function POST(req: Request) {
  try {
    const user = await householdUser(req);
    await invitePartner(user, (await body(req, Invite)).email);
    return NextResponse.json(await householdState(user.id));
  } catch (e) { return await errorResponse(e); }
}
/** Pasangan yang diundang menyetujui atau menolak. */
export async function PATCH(req: Request) {
  try {
    const user = await householdUser(req);
    await respondInvite(user, (await body(req, Respond)).action === "accept");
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
