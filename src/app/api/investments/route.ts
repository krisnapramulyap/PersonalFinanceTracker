import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Holding = z.object({
  account_id: z.string().uuid(),
  name: z.string().trim().min(1, "Nama aset wajib diisi").max(80),
  asset_type: z.enum(["stock", "mutual_fund", "bond", "gold", "crypto", "deposit", "other"]).default("other"),
  symbol: z.string().trim().max(20).nullable().optional(),
  units: z.number().min(0).max(1e15).nullable().optional(),
  cost_basis: z.number().min(0).max(1e13),
  market_value: z.number().min(0).max(1e13),
  valued_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

/** Posisi investasi + ringkasan. Nilai pasar diisi manual; untung/rugi belum terealisasi bukan pemasukan/pengeluaran. */
export const GET = route(async ({ q }) => {
  const holdings = await q(
    `select h.id, h.account_id, a.name as account_name, h.name, h.asset_type, h.symbol, h.units, h.cost_basis, h.market_value,
            h.market_value - h.cost_basis as gain,
            case when h.cost_basis > 0 then round((h.market_value - h.cost_basis) / h.cost_basis * 100, 2) end as gain_pct,
            h.valued_at, h.note, h.is_active
       from investment_holdings h join accounts a on a.id = h.account_id
      order by h.is_active desc, h.market_value desc limit 500`);
  const accounts = await q(
    "select id, name, balance from account_balances where type = 'investment' and is_active order by sort_order, name");
  const [nw] = await q<{ inv: unknown }>("select public.net_worth()->'investment' as inv");
  return { holdings, accounts, summary: nw.inv };
});

export const POST = route(async ({ req, q }) => {
  const h = await body(req, Holding);
  const [row] = await q<{ id: string }>(
    `insert into investment_holdings (account_id, name, asset_type, symbol, units, cost_basis, market_value, valued_at, note)
     values ($1::uuid, $2, $3, $4, $5, $6, $7, coalesce($8::date, current_date), $9) returning id`,
    [h.account_id, h.name, h.asset_type, h.symbol || null, h.units ?? null, h.cost_basis, h.market_value, h.valued_at ?? null, h.note || null]);
  return row;
});
