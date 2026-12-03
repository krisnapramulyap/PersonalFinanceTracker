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
  args.push(f.limit, f.offset);
  const rows = await q<{ total: number }>(
    `select *, count(*) over()::int as total from transaction_details
      ${where.length ? "where " + where.join(" and ") : ""}
      order by occurred_at desc, id limit $${args.length - 1} offset $${args.length}`, args);
  const total = rows[0]?.total ?? 0;
  if (!rows.length && f.offset > 0) {
    const [c] = await q<{ n: number }>(`select count(*)::int as n from transaction_details ${where.length ? "where " + where.join(" and ") : ""}`, args.slice(0, -2));
    return { rows: [], total: c.n };
  }
  return { rows: rows.map(({ total: _t, ...r }) => r), total };
});
