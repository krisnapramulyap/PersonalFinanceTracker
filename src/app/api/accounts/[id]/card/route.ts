import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Card = z.object({
  credit_limit: z.number().min(0).max(1e13).nullable().optional(),
  statement_day: z.number().int().min(1).max(31).nullable().optional(),
  due_day: z.number().int().min(1).max(31).nullable().optional(),
  annual_fee: z.number().min(0).max(1e13).optional(),
  interest_rate_pct: z.number().min(0).max(100).nullable().optional(),
  status: z.enum(["active", "blocked", "closed"]).optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [card] = await q("select credit_limit, statement_day, due_day, annual_fee, interest_rate_pct, status, note from credit_card_details where account_id = $1::uuid", [params.id]);
  return { card: card ?? null };
});

/** Simpan data kartu (limit, tanggal tagihan/jatuh tempo, iuran, bunga, status). Hanya informasi; tidak mengubah saldo. */
export const PUT = route<{ id: string }>(async ({ req, q, params }) => {
  const c = await body(req, Card);
  const [acc] = await q<{ type: string }>("select type from accounts where id = $1::uuid", [params.id]);
  if (!acc) throw new HttpError(404, "Rekening tidak ditemukan.");
  await q(
    `insert into credit_card_details (account_id, credit_limit, statement_day, due_day, annual_fee, interest_rate_pct, status, note)
     values ($1::uuid, $2, $3, $4, coalesce($5, 0), $6, coalesce($7, 'active'), $8)
     on conflict (account_id) do update set credit_limit = $2, statement_day = $3, due_day = $4, annual_fee = coalesce($5, credit_card_details.annual_fee),
       interest_rate_pct = $6, status = coalesce($7, credit_card_details.status), note = $8`,
    [params.id, c.credit_limit ?? null, c.statement_day ?? null, c.due_day ?? null, c.annual_fee ?? null, c.interest_rate_pct ?? null, c.status ?? null, c.note ?? null]);
  return { ok: true };
});
