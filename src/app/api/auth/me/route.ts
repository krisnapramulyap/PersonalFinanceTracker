import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  return NextResponse.json(user);
}
