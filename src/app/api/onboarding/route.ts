import { NextResponse } from "next/server";
import { z } from "zod";
import { body, errorResponse } from "@/server/http";
import { householdUser } from "@/server/household";
import { onboardingState, updateOnboarding } from "@/server/onboarding";

export const runtime = "nodejs";

const Patch = z.object({ tour: z.enum(["new", "seen"]).optional(), hidden: z.boolean().optional() });

export async function GET(req: Request) {
  try { return NextResponse.json(await onboardingState(await householdUser(req))); } catch (e) { return await errorResponse(e); }
}
/** Tandai tur selesai/diulang dan sembunyikan/tampilkan daftar langkah awal. */
export async function PATCH(req: Request) {
  try {
    const user = await householdUser(req);
    await updateOnboarding(user, await body(req, Patch));
    return NextResponse.json(await onboardingState(user));
  } catch (e) { return await errorResponse(e); }
}
