import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  asset_type: z.enum(["stock", "mutual_fund", "bond", "gold", "crypto", "deposit", "other"]).optional(),
  symbol: z.string().trim().max(20).nullable().optional(),
  units: z.number().min(0).max(1e15).nullable().optional(),
  cost_basis: z.number().min(0).max(1e13).optional(),
  market_value: z.number().min(0).max(1e13).optional(),
  valued_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(300).nullable().optional(),
  is_active: z.boolean().optional(),
  external_symbol: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/).nullable().optional(),
  price_divisor: z.number().positive().max(1e9).optional(),
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await q(`update investment_holdings set ${sets} where id = $1::uuid returning id`, [params.id, ...keys.map((k) => p[k])]);
  if (!rows.length) throw new HttpError(404, "Aset tidak ditemukan.");
  return { ok: true };
});

/** Menghapus posisi tidak mengubah saldo rekening investasi (saldo diturunkan dari transaksi). */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from investment_holdings where id = $1::uuid", [params.id]);
  return { ok: true };
});
