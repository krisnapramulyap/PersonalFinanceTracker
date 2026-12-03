import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { withOwner } from "@/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron: membuat pengingat untuk semua pengguna dan membersihkan yang lama. Butuh CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  const created = await withOwner(async (q) => (await q<{ n: number }>("select generate_all_reminders() as n"))[0].n);
  return NextResponse.json({ ok: true, created });
}
