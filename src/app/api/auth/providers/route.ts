import { NextResponse } from "next/server";
import { googleEnabled, googleIosClientId } from "@/server/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Penyedia login yang aktif (tombol Google hanya tampil bila dikonfigurasi dan bukan di deploy preview). */
export function GET() {
  return NextResponse.json({ google: googleEnabled(), google_ios_client_id: googleIosClientId() });
}
