import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  account_id: z.uuid(),
  category_id: z.uuid(),
  amount: z.number().positive().max(999_999_999_999),
  occurred_at: z.iso.datetime({ offset: true }),
  description: z.string().max(200).nullish().transform((v) => (v?.trim() ? v.trim() : null)),
  note: z.string().max(1000).nullish().transform((v) => (v?.trim() ? v.trim() : null)),
  payment_method: z.enum(["cash", "debit", "credit", "transfer", "qris", "ewallet", "other"]).nullish(),
  // kontrol versi (opsional): nilai `version` dari GET; bila baris sudah diubah perangkat lain, ditolak 409 alih-alih menimpa diam-diam
  if_version: z.string().max(40).nullish(),
});

const VERSION_SQL = `to_char(updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Versi baris untuk kontrol bentrok pada PATCH (tanpa kolom baru: memakai updated_at). */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [r] = await q<{ version: string; amount: number; occurred_at: string; description: string | null }>(
    `select ${VERSION_SQL} as version, amount, occurred_at, description from transactions where id = $1::uuid`, [params.id]);
  if (!r) throw new HttpError(404, "Transaksi tidak ditemukan atau tidak dapat diubah dari sini.");
  // `server` = nilai terkini, untuk membandingkan saat konflik perubahan offline
  return { id: params.id, version: r.version, server: { amount: r.amount, occurred_at: r.occurred_at, description: r.description } };
});

/** Ubah pemasukan/pengeluaran biasa. Transfer & transaksi utang dikelola dari fiturnya masing-masing. */
export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const d = await body(req, Patch);
  const rows = await q(
    `update transactions set account_id = $2, category_id = $3, amount = $4, occurred_at = $5, description = $6, note = $7, payment_method = $8
      where id = $1 and kind in ('income', 'expense') and bill_id is null and subscription_id is null
        and not exists (select 1 from transaction_refunds r where r.refund_tx_id = transactions.id)
        and ($9::text is null or ${VERSION_SQL} = $9::text) returning id`,
    [params.id, d.account_id, d.category_id, d.amount, d.occurred_at, d.description, d.note, d.payment_method ?? null, d.if_version ?? null]);
  if (!rows.length && d.if_version) {
    const [still] = await q("select 1 from transactions where id = $1::uuid and kind in ('income', 'expense') and bill_id is null and subscription_id is null", [params.id]);
    if (still) throw new HttpError(409, "Transaksi ini sudah diubah di perangkat lain. Muat ulang lalu ubah lagi.");
  }
  if (!rows.length) throw new HttpError(404, "Transaksi tidak ditemukan atau tidak dapat diubah dari sini.");
  return { ok: true };
});

/** Hapus. Opsional `?if_version=`: bila baris sudah diubah di perangkat lain, ditolak 409 (dipakai antrean offline). */
export const DELETE = route<{ id: string }>(async ({ req, q, params }) => {
  const v = query(req).get("if_version");
  if (v) {
    const [r] = await q<{ version: string }>(`select ${VERSION_SQL} as version from transactions where id = $1::uuid`, [params.id]);
    if (r && r.version !== v) throw new HttpError(409, "Transaksi ini sudah diubah di perangkat lain. Muat ulang lalu ubah lagi.");
  }
  await q("select delete_transaction($1::uuid)", [params.id]);
  return { ok: true };
});
