import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  amount: z.number().positive().max(999_999_999_999),
  account_id: z.string().uuid(),
  occurred_at: z.iso.datetime({ offset: true }),
  note: z.string().max(1000).nullish().transform((v) => (v?.trim() ? v.trim() : null)),
});

/** Ubah refund (id = id tautan refund). Batas total refund dijaga database. */
export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const d = await body(req, Patch);
  const rows = await q(
    `update transactions t set account_id = $2::uuid, amount = $3, occurred_at = $4, note = $5
      from transaction_refunds r where r.id = $1::uuid and r.refund_tx_id = t.id returning t.id`,
    [params.id, d.account_id, d.amount, d.occurred_at, d.note]);
  if (!rows.length) throw new HttpError(404, "Refund tidak ditemukan.");
  return { ok: true };
});

/** Hapus refund: pengeluaran asal kembali penuh. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  const [r] = await q<{ refund_tx_id: string }>("select refund_tx_id from transaction_refunds where id = $1::uuid", [params.id]);
  if (!r) throw new HttpError(404, "Refund tidak ditemukan.");
  await q("select delete_transaction($1::uuid)", [r.refund_tx_id]);
  return { ok: true };
});
