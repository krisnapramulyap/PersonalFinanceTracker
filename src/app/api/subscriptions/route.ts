import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Sub = z.object({
  name: z.string().trim().min(1, "Nama langganan wajib diisi").max(80),
  amount: z.number().positive("Nominal harus lebih dari 0").max(1e13),
  period: z.enum(["weekly", "monthly", "yearly"]).default("monthly"),
  next_payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal pembayaran tidak valid"),
  account_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  auto_record: z.boolean().default(false),
  remind_days_before: z.number().int().min(0).max(30).default(2),
  note: z.string().trim().max(500).nullable().optional(),
});

export const GET = route(async ({ q }) => ({
  rows: await q(
    `select s.id, s.name, s.amount, s.period, s.next_payment_date, s.account_id, a.name as account_name, s.category_id,
            s.auto_record, s.remind_days_before, s.is_active, s.note,
            (select max(t.occurred_at) from transactions t where t.subscription_id = s.id) as last_paid_at
       from subscriptions s left join accounts a on a.id = s.account_id
      order by (not s.is_active), s.next_payment_date, s.name limit 500`),
}));

export const POST = route(async ({ req, q }) => {
  const s = await body(req, Sub);
  const [row] = await q<{ id: string }>(
    `insert into subscriptions (name, amount, period, next_payment_date, account_id, category_id, auto_record, remind_days_before, note)
     values ($1, $2, $3, $4::date, $5::uuid, $6::uuid, $7, $8, $9) returning id`,
    [s.name, s.amount, s.period, s.next_payment_date, s.account_id ?? null, s.category_id ?? null, s.auto_record, s.remind_days_before, s.note ?? null]);
  return row;
});
