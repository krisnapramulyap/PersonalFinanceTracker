import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  from_pocket_id: z.uuid(),
  to_pocket_id: z.uuid(),
  amount: z.number().positive().max(999_999_999_999),
  description: z.string().trim().max(200).nullish(),
});

/** Pindahkan alokasi antar-Pocket pada rekening yang sama. */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Schema);
  await q("select pocket_move($1::uuid, $2::uuid, $3::numeric, $4)", [b.from_pocket_id, b.to_pocket_id, b.amount, b.description ?? null]);
  return { ok: true };
});
