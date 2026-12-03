import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Pay = z.object({
  amount: z.number().positive("Nominal harus lebih dari 0").max(1e13),
  account_id: z.string().uuid().nullable().optional(),
  paid_at: z.string().datetime({ offset: true }).optional(),
  note: z.string().trim().max(200).nullable().optional(),
  client_ref: z.string().uuid().optional(),
});

export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Pay);
  const [row] = await q<{ id: string }>(
    "select pay_debt($1::uuid, $2, $3::uuid, coalesce($4::timestamptz, now()), $5, $6::uuid) as id",
    [params.id, p.amount, p.account_id ?? null, p.paid_at ?? null, p.note ?? null, p.client_ref ?? null]);
  return row;
});
