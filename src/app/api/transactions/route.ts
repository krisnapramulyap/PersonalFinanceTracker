import { z } from "zod";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Q = z.object({
  kind: z.enum(["all", "income", "expense", "transfer", "debt"]).default("all"),
  account: z.uuid().optional(),
  category: z.uuid().optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  q: z.string().max(100).optional(),
  bill: z.uuid().optional(),
  subscription: z.uuid().optional(),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(40),
  // Pemasukan/pengeluaran biasa tanpa kategori (bukan tagihan, langganan, atau refund); untuk pengingat di iPhone.
  uncategorized: z.literal("1").optional(),
});

const KIND_SETS: Record<string, string[]> = {
  income: ["income"], expense: ["expense"], transfer: ["transfer_in", "transfer_out"],
  debt: ["debt_in", "debt_out", "debt_repay", "debt_collect"],
};

/** Riwayat transaksi dengan filter. RLS memastikan hanya data milik pengguna. */
export const GET = route(async ({ req, q }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Parameter filter tidak valid.");
  const f = p.data;
  const where: string[] = [];
  const args: unknown[] = [];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace("?", `$${args.length}`)); };

  if (f.kind !== "all") add("kind = any(?::text[])", KIND_SETS[f.kind]);
  if (f.uncategorized) where.push("category_id is null and kind = any(array['income','expense']) and bill_id is null and subscription_id is null and coalesce(description, '') not like 'Refund:%'");
  if (f.account) add("account_id = ?::uuid", f.account);
  if (f.category) add("category_id = ?::uuid", f.category);
  if (f.bill) add("bill_id = ?::uuid", f.bill);
  if (f.subscription) add("subscription_id = ?::uuid", f.subscription);
  if (f.from) add("occurred_at >= ?::timestamptz", f.from);
  if (f.to) add("occurred_at < ?::timestamptz", f.to);
  if (f.q?.trim()) {
    const like = `%${f.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    args.push(like);
    const n = args.length;
    where.push(`(description ilike $${n} or merchant ilike $${n} or note ilike $${n})`);
  }
  const whereSql = where.length ? "where " + where.join(" and ") : "";
  const rows = await q(
    `select d.*, fx.currency as fx_currency, fx.original_amount as fx_amount, fx.fx_rate
       from (select * from transaction_details ${whereSql} order by occurred_at desc, id limit $${args.length + 1} offset $${args.length + 2}) d
       left join transaction_fx fx on fx.transaction_id = d.id order by d.occurred_at desc, d.id`,
    [...args, f.limit, f.offset]);
  // total hanya dihitung bila perlu (halaman penuh atau bukan halaman pertama)
  const total = f.offset === 0 && rows.length < f.limit
    ? rows.length
    : (await q<{ n: number }>(`select count(*)::int as n from transaction_details ${whereSql}`, args))[0].n;
  return { rows, total };
});
