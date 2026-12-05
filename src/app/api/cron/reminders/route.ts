import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { withOwner } from "@/server/db";
import { pushPendingReminders } from "@/server/push-reminders";
import { isPushConfigured } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron: membuat pengingat untuk semua pengguna, membersihkan yang lama, lalu mengirim push untuk pengingat baru. Butuh CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  const created = await withOwner(async (q) => (await q<{ n: number }>("select generate_all_reminders() as n"))[0].n);
  const push = isPushConfigured() ? await pushPendingReminders().catch((e) => { console.error("[push] cron gagal", e); return null; }) : null;
  const cleaned = await withOwner(async (q) => (await q("select housekeeping() as h"))[0].h).catch(() => null);
  return NextResponse.json({ ok: true, created, push, cleaned });
}
