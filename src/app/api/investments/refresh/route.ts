import { route } from "@/server/http";
import { fetchIdrRate } from "@/server/market-data";
import { unitPrice } from "@/lib/market-data";

export const runtime = "nodejs";

/** Perbarui harga aset berkode (external_symbol) dari sumber terbuka. Aksi pengguna; nilai pasar diturunkan dari unit × harga. */
export const POST = route(async ({ q }) => {
  const hs = await q<{ id: string; external_symbol: string; price_divisor: string; units: string | null }>(
    "select id, external_symbol, price_divisor::text, units::text from investment_holdings where external_symbol is not null and is_active");
  const symbols = [...new Set(hs.map((h) => h.external_symbol))];
  const rates = new Map((await Promise.all(symbols.map(async (s) => [s, await fetchIdrRate(s)] as const))));
  let updated = 0; const skipped: string[] = []; const failed: string[] = [];
  for (const h of hs) {
    const r = rates.get(h.external_symbol);
    if (!r) { failed.push(h.external_symbol); continue; }
    if (!(Number(h.units) > 0)) { skipped.push(h.id); continue; }
    await q(
      `insert into investment_prices (holding_id, price, as_of, source) values ($1::uuid, $2, $3::date, 'frankfurter')
       on conflict (holding_id, as_of) do update set price = excluded.price, source = 'frankfurter'`,
      [h.id, unitPrice(r.rate, Number(h.price_divisor)), r.date]);
    await q("update investment_holdings set price_synced_at = now() where id = $1::uuid", [h.id]);
    updated++;
  }
  return { updated, skipped: skipped.length, failed: [...new Set(failed)], source: "frankfurter" };
});
