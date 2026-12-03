import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { withOwner } from "@/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Vercel Cron (lihat vercel.json): mencatat langganan auto_record yang jatuh tempo untuk semua pengguna.
 * Vercel mengirim `Authorization: Bearer $CRON_SECRET`. Tanpa CRON_SECRET endpoint ini menolak semua permintaan.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });

  // Tanggal acuan = hari ini di WIB agar jadwal tengah malam Indonesia tidak terlewat.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const recorded = await withOwner(async (q) => {
    const [r] = await q<{ n: number }>("select process_all_due_subscriptions($1::date) as n", [today]);
    return r.n;
  });
  return NextResponse.json({ ok: true, recorded, today });
}
