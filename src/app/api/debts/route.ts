import { z } from "zod";
import { body, query, route } from "@/server/http";

export const runtime = "nodejs";

const Debt = z.object({
  direction: z.enum(["payable", "receivable"]),
  person_name: z.string().trim().min(1, "Nama orang wajib diisi").max(80),
  amount: z.number().positive("Nominal harus lebih dari 0").max(1e13),
  account_id: z.string().uuid().nullable().optional(),
  occurred_at: z.string().datetime({ offset: true }).optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  description: z.string().trim().max(200).nullable().optional(),
  client_ref: z.string().uuid().optional(),
});

/** Daftar utang/piutang beserta sisa. ?direction=payable|receivable  ?status=active|paid */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const dir = sp.get("direction");
  const status = sp.get("status");
  return {
    rows: await q(
      `select id, direction, person_name, amount, paid_amount, remaining_amount, account_id, occurred_at, due_date,
              description, status, created_at
         from debt_balances
        where ($1::text is null or direction = $1)
          and ($2::text is null or ($2 = 'paid' and status = 'paid') or ($2 = 'active' and status <> 'paid'))
        order by (status = 'paid'), due_date nulls last, occurred_at desc limit 500`,
      [dir === "payable" || dir === "receivable" ? dir : null, status === "paid" || status === "active" ? status : null]),
  };
});

export const POST = route(async ({ req, q }) => {
  const d = await body(req, Debt);
  const [row] = await q<{ id: string }>(
    "select create_debt($1, $2, $3, $4::uuid, coalesce($5::timestamptz, now()), $6::date, $7, $8::uuid) as id",
    [d.direction, d.person_name, d.amount, d.account_id ?? null, d.occurred_at ?? null, d.due_date ?? null, d.description ?? null, d.client_ref ?? null]);
  return row;
});
