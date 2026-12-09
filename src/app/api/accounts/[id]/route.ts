import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { toBase } from "@/lib/currency";
import { accountFx } from "@/server/fx";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1, "Nama rekening wajib diisi").max(60).optional(),
  type: z.enum(["cash", "bank", "ewallet", "savings", "credit", "investment", "other"]).optional(),
  icon: z.string().max(40).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid").optional(),
  initial_balance: z.number().finite().min(-1e12).max(1e12).optional(),
  is_active: z.boolean().optional(),
  default_alloc_method: z.enum(["direct", "manual", "unallocated"]).optional(),
});

/** Detail rekening + ringkasan arus kas untuk halaman riwayat. */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [acc] = await q(
    `select ab.id, ab.name, ab.type, ab.icon, ab.color, ab.initial_balance, ab.balance, ab.is_active, ab.tx_count,
            anb.currency, anb.balance_native, ac.initial_native, ac.initial_rate,
            al.pockets_total, al.pocket_count, al.reserved_total, al.unallocated, al.overallocated, al.allocated_pct, al.default_alloc_method
       from account_balances ab join account_allocations al on al.account_id = ab.id
       left join account_native_balances anb on anb.account_id = ab.id left join account_currency ac on ac.account_id = ab.id
      where ab.id = $1::uuid`, [params.id]);
  if (!acc) throw new HttpError(404, "Rekening tidak ditemukan.");
  const [sum] = await q(
    `select coalesce(sum(amount) filter (where kind = 'income' and not exists (select 1 from transaction_refunds r where r.refund_tx_id = transactions.id)), 0) as income,
            coalesce(sum(amount) filter (where kind = 'expense'), 0) - coalesce(sum(amount) filter (where exists (select 1 from transaction_refunds r where r.refund_tx_id = transactions.id)), 0) as expense,
            coalesce(sum(amount) filter (where kind = 'transfer_in'), 0) as transfer_in,
            coalesce(sum(amount) filter (where kind = 'transfer_out'), 0) as transfer_out
       from transactions where account_id = $1::uuid`, [params.id]);
  return { account: acc, summary: sum };
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  // Rekening asing: saldo awal diisi dalam mata uang rekening; nilai dasar mengikuti kurs awal yang tersimpan.
  const fx = p.initial_balance !== undefined ? await accountFx(q, params.id) : null;
  if (fx && p.initial_balance !== undefined) {
    await q("update account_currency set initial_native = $2::numeric where account_id = $1::uuid", [params.id, p.initial_balance]);
    p.initial_balance = toBase(p.initial_balance, fx.initialRate);
  }
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  try {
    const rows = await q(`update accounts set ${sets} where id = $1::uuid returning id`, [params.id, ...keys.map((k) => p[k])]);
    if (!rows.length) throw new HttpError(404, "Rekening tidak ditemukan.");
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama rekening sudah dipakai.");
    throw e;
  }
  return { ok: true };
});

/** Hapus hanya jika belum dipakai; selain itu sarankan menonaktifkan agar riwayat tetap utuh. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  const [u] = await q<{ n: number }>(
    `select (select count(*) from transactions where account_id = $1::uuid)
          + (select count(*) from debts where account_id = $1::uuid)
          + (select count(*) from debt_payments where account_id = $1::uuid)
          + (select count(*) from bills where account_id = $1::uuid)
          + (select count(*) from subscriptions where account_id = $1::uuid) as n`, [params.id]);
  if (Number(u.n) > 0) throw new HttpError(409, "Rekening ini sudah dipakai oleh transaksi atau jadwal. Nonaktifkan saja agar riwayat tetap utuh.");
  await q("delete from accounts where id = $1::uuid", [params.id]);
  return { ok: true };
});
