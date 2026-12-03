import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  account_id: z.uuid(),
  category_id: z.uuid(),
  amount: z.number().positive().max(999_999_999_999),
  occurred_at: z.iso.datetime({ offset: true }),
  description: z.string().max(200).nullish().transform((v) => (v?.trim() ? v.trim() : null)),
  note: z.string().max(1000).nullish().transform((v) => (v?.trim() ? v.trim() : null)),
  payment_method: z.enum(["cash", "debit", "credit", "transfer", "qris", "ewallet", "other"]).nullish(),
});

/** Ubah pemasukan/pengeluaran biasa. Transfer & transaksi utang dikelola dari fiturnya masing-masing. */
export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const d = await body(req, Patch);
  const rows = await q(
    `update transactions set account_id = $2, category_id = $3, amount = $4, occurred_at = $5, description = $6, note = $7, payment_method = $8
      where id = $1 and kind in ('income', 'expense') and bill_id is null and subscription_id is null returning id`,
    [params.id, d.account_id, d.category_id, d.amount, d.occurred_at, d.description, d.note, d.payment_method ?? null]);
  if (!rows.length) throw new HttpError(404, "Transaksi tidak ditemukan atau tidak dapat diubah dari sini.");
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("select delete_transaction($1::uuid)", [params.id]);
  return { ok: true };
});
