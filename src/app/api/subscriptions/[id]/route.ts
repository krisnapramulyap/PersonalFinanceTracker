import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  amount: z.number().positive().max(1e13).optional(),
  period: z.enum(["weekly", "monthly", "yearly"]).optional(),
  next_payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  account_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  auto_record: z.boolean().optional(),
  remind_days_before: z.number().int().min(0).max(30).optional(),
  is_active: z.boolean().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [sub] = await q(
    `select id, name, amount, period, next_payment_date, account_id, category_id, auto_record, remind_days_before, is_active, note
       from subscriptions where id = $1::uuid`, [params.id]);
  if (!sub) throw new HttpError(404, "Langganan tidak ditemukan.");
  const payments = await q(
    `select id, amount, occurred_at, period_date, account_name, source from transaction_details
      where subscription_id = $1::uuid order by occurred_at desc limit 200`, [params.id]);
  return { subscription: sub, payments };
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const cols = [...keys] as string[];
  const vals: unknown[] = keys.map((k) => p[k]);
  if (p.next_payment_date) { cols.push("anchor_day"); vals.push(Number(p.next_payment_date.slice(8, 10))); }
  const sets = cols.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await q(`update subscriptions set ${sets} where id = $1::uuid returning id`, [params.id, ...vals]);
  if (!rows.length) throw new HttpError(404, "Langganan tidak ditemukan.");
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from subscriptions where id = $1::uuid", [params.id]);
  return { ok: true };
});
