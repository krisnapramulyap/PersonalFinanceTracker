import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  bill_type: z.enum(["vehicle_loan", "mortgage", "credit_card", "electricity", "water", "internet", "phone", "other"]).optional(),
  amount: z.number().positive().max(1e13).optional(),
  next_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  frequency: z.enum(["once", "weekly", "monthly", "yearly"]).optional(),
  account_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  total_installments: z.number().int().min(1).max(600).nullable().optional(),
  remind_days_before: z.number().int().min(0).max(30).optional(),
  is_active: z.boolean().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

/** Detail + riwayat pembayaran (transaksi pengeluaran yang terhubung). */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [bill] = await q(
    `select id, name, bill_type, amount, next_due_date, frequency, account_id, category_id, total_installments,
            paid_installments, remind_days_before, is_active, note from bills where id = $1::uuid`, [params.id]);
  if (!bill) throw new HttpError(404, "Tagihan tidak ditemukan.");
  const payments = await q(
    `select id, amount, occurred_at, period_date, account_name from transaction_details
      where bill_id = $1::uuid order by occurred_at desc limit 200`, [params.id]);
  return { bill, payments };
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const cols = [...keys] as string[];
  const vals: unknown[] = keys.map((k) => p[k]);
  // tanggal diubah manual -> tanggal jangkar ikut berubah
  if (p.next_due_date) { cols.push("anchor_day"); vals.push(Number(p.next_due_date.slice(8, 10))); }
  const sets = cols.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await q(`update bills set ${sets} where id = $1::uuid returning id`, [params.id, ...vals]);
  if (!rows.length) throw new HttpError(404, "Tagihan tidak ditemukan.");
  return { ok: true };
});

/** Hapus tagihan. Pembayaran yang sudah tercatat tetap ada sebagai pengeluaran biasa. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from bills where id = $1::uuid", [params.id]);
  return { ok: true };
});
