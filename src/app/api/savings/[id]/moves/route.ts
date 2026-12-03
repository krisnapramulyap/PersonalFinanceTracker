import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Move = z.object({
  kind: z.enum(["deposit", "withdraw"]),
  amount: z.number().positive("Nominal harus lebih dari 0").max(1e13),
  occurred_at: z.string().datetime({ offset: true }).optional(),
  note: z.string().trim().max(200).nullable().optional(),
  client_ref: z.string().uuid().optional(),
});

export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const m = await body(req, Move);
  const [row] = await q<{ id: string }>(
    "select savings_move($1::uuid, $2, $3, coalesce($4::timestamptz, now()), $5, $6::uuid) as id",
    [params.id, m.kind, m.amount, m.occurred_at ?? null, m.note ?? null, m.client_ref ?? null]);
  return row;
});
