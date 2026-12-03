import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Pay = z.object({
  account_id: z.string().uuid().nullable().optional(),
  amount: z.number().positive("Nominal harus lebih dari 0").max(1e13).nullable().optional(),
  paid_at: z.string().datetime({ offset: true }).optional(),
  client_ref: z.string().uuid().optional(),
});

/** Bayar periode berjalan -> pengeluaran tercatat, jatuh tempo maju (atau selesai jika cicilan terakhir). */
export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Pay);
  const [row] = await q<{ id: string }>(
    "select pay_bill($1::uuid, $2::uuid, $3, coalesce($4::timestamptz, now()), $5::uuid) as id",
    [params.id, p.account_id ?? null, p.amount ?? null, p.paid_at ?? null, p.client_ref ?? null]);
  return row;
});
