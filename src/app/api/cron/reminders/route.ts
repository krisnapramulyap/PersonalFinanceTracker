import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { withOwner } from "@/server/db";
import { pushPendingReminders } from "@/server/push-reminders";
import { isPushConfigured } from "@/server/push";
import { syncAllGmail } from "@/server/gmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel Cron: membuat pengingat untuk semua pengguna, membersihkan yang lama, lalu mengirim push untuk pengingat baru, lalu membaca email bank baru dari Gmail yang tersambung. Butuh CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  const created = await withOwner(async (q) => (await q<{ n: number }>("select generate_all_reminders() as n"))[0].n);
  const push = isPushConfigured() ? await pushPendingReminders().catch((e) => { console.error("[push] cron gagal", e); return null; }) : null;
  const gmail = await syncAllGmail().catch((e) => { console.error("[gmail] cron gagal", (e as Error).message); return null; });
  const cleaned = await withOwner(async (q) => (await q("select housekeeping() as h"))[0].h).catch(() => null);
  return NextResponse.json({ ok: true, created, push, gmail, cleaned });
}
