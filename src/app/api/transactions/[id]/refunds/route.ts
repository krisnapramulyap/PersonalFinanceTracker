import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Create = z.object({
  amount: z.number().positive().max(999_999_999_999),
  account_id: z.string().uuid().optional(),           // rekening penerima; bawaan = rekening pengeluaran asal
  occurred_at: z.iso.datetime({ offset: true }).optional(),
  note: z.string().max(1000).nullish().transform((v) => (v?.trim() ? v.trim() : null)),
  client_ref: z.string().uuid().optional(),
});

/** Refund atas pengeluaran ini + sisa yang masih bisa di-refund. */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [orig] = await q<{ amount: number }>("select amount from transactions where id = $1::uuid and kind = 'expense'", [params.id]);
  if (!orig) throw new HttpError(404, "Transaksi tidak ditemukan atau tidak dapat diubah dari sini.");
  const refunds = await q(
    `select r.id, t.id as transaction_id, t.amount, t.occurred_at, t.note, t.account_id, a.name as account_name
       from transaction_refunds r join transactions t on t.id = r.refund_tx_id join accounts a on a.id = t.account_id
      where r.original_tx_id = $1::uuid order by t.occurred_at`, [params.id]);
  const refunded = refunds.reduce((s, r) => s + Number(r.amount), 0);
  return { refunds, refunded, remaining: Math.max(0, Math.round((Number(orig.amount) - refunded) * 100) / 100) };
});

/**
 * Catat refund atas pengeluaran: uang masuk ke rekening (bukan pemasukan), dan pengeluaran/anggaran kategori asal berkurang.
 * Satu transaksi database: pemasukan kas + tautan ke pengeluaran asal.
 */
export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const d = await body(req, Create);
  const [orig] = await q<{ id: string; account_id: string; description: string | null; merchant: string | null }>(
    "select id, account_id, description, merchant from transactions where id = $1::uuid and kind = 'expense'", [params.id]);
  if (!orig) throw new HttpError(404, "Transaksi tidak ditemukan atau tidak dapat diubah dari sini.");
  const label = `Refund: ${orig.description || orig.merchant || "pengeluaran"}`.slice(0, 200);
  const [tx] = await q<{ id: string }>(
    `insert into transactions (account_id, kind, amount, occurred_at, description, note, source, client_ref)
     values ($1::uuid, 'income', $2, coalesce($3::timestamptz, now()), $4, $5, 'manual', $6::uuid) returning id`,
    [d.account_id ?? orig.account_id, d.amount, d.occurred_at ?? null, label, d.note, d.client_ref ?? null]);
  const [link] = await q<{ id: string }>(
    "insert into transaction_refunds (refund_tx_id, original_tx_id) values ($1::uuid, $2::uuid) returning id", [tx.id, orig.id]);
  return { id: link.id, transaction_id: tx.id };
});
