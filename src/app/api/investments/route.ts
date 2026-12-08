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
  external_symbol: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/).nullable().optional(),
  price_divisor: z.number().positive().max(1e9).optional(),
});

/** Posisi investasi + ringkasan. Nilai pasar diisi manual; untung/rugi belum terealisasi bukan pemasukan/pengeluaran. */
export const GET = route(async ({ q }) => {
  const holdings = await q(
    `select h.id, h.account_id, a.name as account_name, h.name, h.asset_type, h.symbol, h.units, h.cost_basis, h.market_value,
            h.market_value - h.cost_basis as gain,
            case when h.cost_basis > 0 then round((h.market_value - h.cost_basis) / h.cost_basis * 100, 2) end as gain_pct,
            h.valued_at, h.note, h.is_active, h.external_symbol, h.price_divisor::float as price_divisor, h.price_synced_at,
            (select p.source from investment_prices p where p.holding_id = h.id order by p.as_of desc limit 1) as price_source,
            case when sum(h.market_value) filter (where h.is_active) over () > 0 and h.is_active then round(h.market_value / sum(h.market_value) filter (where h.is_active) over () * 100, 2) end as allocation_pct,
            pos.realized, pos.dividends, (select count(*)::int from investment_trades t where t.holding_id = h.id) as trade_count
       from investment_holdings h join accounts a on a.id = h.account_id
       left join lateral public.investment_position(h.id) pos on true
      order by h.is_active desc, h.market_value desc limit 500`);
  const accounts = await q(
    "select id, name, balance from account_balances where type = 'investment' and is_active order by sort_order, name");
  const [nw] = await q<{ inv: unknown }>("select public.net_worth()->'investment' as inv");
  const [tot] = await q<{ realized: number; dividends: number }>(
    "select coalesce(sum(pos.realized), 0)::float as realized, coalesce(sum(pos.dividends), 0)::float as dividends from investment_holdings h, lateral public.investment_position(h.id) pos");
  const [nwt] = await q<{ v: number }>("select (public.net_worth()->>'net_worth')::float as v");
  const mv = Number((nw.inv as { market_value?: number }).market_value ?? 0);
  return { holdings, accounts, summary: { ...(nw.inv as object), realized: tot.realized, dividends: tot.dividends, net_worth: nwt.v, share_of_net_worth: nwt.v > 0 ? Math.round(mv / nwt.v * 1000) / 10 : null } };
});

export const POST = route(async ({ req, q }) => {
  const h = await body(req, Holding);
  const [row] = await q<{ id: string }>(
    `insert into investment_holdings (account_id, name, asset_type, symbol, units, cost_basis, market_value, valued_at, note, external_symbol, price_divisor)
     values ($1::uuid, $2, $3, $4, $5, $6, $7, coalesce($8::date, current_date), $9, $10, $11) returning id`,
    [h.account_id, h.name, h.asset_type, h.symbol || null, h.units ?? null, h.cost_basis, h.market_value, h.valued_at ?? null, h.note || null, h.external_symbol ?? null, h.price_divisor ?? 1]);
  return row;
});
