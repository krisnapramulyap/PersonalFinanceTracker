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
  // alokasi Pocket terjadwal: memindahkan saldo utama ke Pocket bila dananya cukup (tidak membuat transaksi)
  const allocated = await withOwner(async (q) => (await q<{ n: number }>("select process_all_pocket_schedules($1::date) as n", [today]))[0].n);
  return NextResponse.json({ ok: true, recorded, allocated, today });
}
