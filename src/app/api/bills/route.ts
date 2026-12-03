import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const BILL_TYPES = ["vehicle_loan", "mortgage", "credit_card", "electricity", "water", "internet", "phone", "other"] as const;

const Bill = z.object({
  name: z.string().trim().min(1, "Nama tagihan wajib diisi").max(80),
  bill_type: z.enum(BILL_TYPES).default("other"),
  amount: z.number().positive("Nominal harus lebih dari 0").max(1e13),
  next_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal jatuh tempo tidak valid"),
  frequency: z.enum(["once", "weekly", "monthly", "yearly"]).default("monthly"),
  account_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  total_installments: z.number().int().min(1).max(600).nullable().optional(),
  paid_installments: z.number().int().min(0).max(600).default(0),
  remind_days_before: z.number().int().min(0).max(30).default(3),
  note: z.string().trim().max(500).nullable().optional(),
});

/** Daftar tagihan/cicilan. ?status=active|done */
export const GET = route(async ({ req, q }) => {
  const status = query(req).get("status");
  return {
    rows: await q(
      `select b.id, b.name, b.bill_type, b.amount, b.next_due_date, b.frequency, b.account_id, a.name as account_name,
              b.category_id, b.total_installments, b.paid_installments, b.remind_days_before, b.is_active, b.note,
              (select max(t.occurred_at) from transactions t where t.bill_id = b.id) as last_paid_at
         from bills b left join accounts a on a.id = b.account_id
        where ($1::text is null or ($1 = 'active' and b.is_active) or ($1 = 'done' and not b.is_active))
        order by (not b.is_active), b.next_due_date, b.name limit 500`,
      [status === "active" || status === "done" ? status : null]),
  };
});

export const POST = route(async ({ req, q }) => {
  const b = await body(req, Bill);
  if (b.total_installments && b.paid_installments > b.total_installments) throw new HttpError(400, "Cicilan terbayar melebihi total cicilan.");
  if (b.frequency === "once" && b.total_installments) throw new HttpError(400, "Tagihan sekali bayar tidak memakai cicilan.");
  const done = !!b.total_installments && b.paid_installments >= b.total_installments;
  const [row] = await q<{ id: string }>(
    `insert into bills (name, bill_type, amount, next_due_date, frequency, account_id, category_id, total_installments,
                        paid_installments, remind_days_before, note, is_active)
     values ($1, $2, $3, $4::date, $5, $6::uuid, $7::uuid, $8, $9, $10, $11, $12) returning id`,
    [b.name, b.bill_type, b.amount, b.next_due_date, b.frequency, b.account_id ?? null, b.category_id ?? null,
     b.total_installments ?? null, b.paid_installments, b.remind_days_before, b.note ?? null, !done]);
  return row;
});
