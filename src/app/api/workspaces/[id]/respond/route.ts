import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdUser } from "@/server/household";
import { respondInvitation, workspaceState } from "@/server/workspaces";

export const runtime = "nodejs";
const Respond = z.object({ action: z.enum(["accept", "decline"]) });

/** Yang diundang menyetujui atau menolak. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await householdUser(req);
    const id = z.uuid().parse((await params).id);
    await respondInvitation(user, id, (await body(req, Respond)).action === "accept");
    return NextResponse.json(await workspaceState(user));
  } catch (e) { return await errorResponse(e); }
}
