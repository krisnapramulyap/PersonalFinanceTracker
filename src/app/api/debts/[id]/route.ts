import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  person_name: z.string().trim().min(1).max(80).optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  description: z.string().trim().max(200).nullable().optional(),
});

export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [debt] = await q(
    `select id, direction, person_name, amount, paid_amount, remaining_amount, account_id, occurred_at, due_date, description, status
       from debt_balances where id = $1::uuid`, [params.id]);
  if (!debt) throw new HttpError(404, "Data tidak ditemukan.");
  const payments = await q(
    `select p.id, p.amount, p.paid_at, p.note, a.name as account_name
       from debt_payments p left join accounts a on a.id = p.account_id
      where p.debt_id = $1::uuid order by p.paid_at desc`, [params.id]);
  return { debt, payments };
});

/** Ubah keterangan/jatuh tempo saja; nominal & pergerakan kas tidak diubah agar saldo tetap konsisten. */
export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await q(`update debts set ${sets} where id = $1::uuid returning id`, [params.id, ...keys.map((k) => p[k])]);
  if (!rows.length) throw new HttpError(404, "Data tidak ditemukan.");
  return { ok: true };
});

/** Menghapus utang juga menghapus pembayaran & transaksi kas terkait (kas kembali seperti sebelum dicatat). */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from debts where id = $1::uuid", [params.id]);
  return { ok: true };
});
