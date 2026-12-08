import { route } from "@/server/http";
import { fetchGoldPrices, fetchIdrRate, fetchIdxPrices } from "@/server/market-data";
import { GOLD_BRANDS, idxCode, unitPrice } from "@/lib/market-data";

export const runtime = "nodejs";

/** Perbarui harga aset berkode (external_symbol): saham BEI dari IDX Edge, emas bermerek dari Emas API ID, lainnya dari Frankfurter. Aksi pengguna; nilai pasar diturunkan dari unit × harga. */
export const POST = route(async ({ q }) => {
  // Saham BEI memakai kuota kunci milik pemasang aplikasi: aset yang baru disinkronkan (default 10 menit) dilewati tanpa memanggil sumber.
  const minGap = Math.max(0, Number(process.env.IDX_MIN_INTERVAL_SECONDS ?? 600) || 0);
  const hs = await q<{ id: string; external_symbol: string; price_divisor: string; units: string | null; recent: boolean }>(
    `select id, external_symbol, price_divisor::text, units::text,
            (price_synced_at is not null and price_synced_at > now() - make_interval(secs => $1::int)) as recent
       from investment_holdings where external_symbol is not null and is_active`, [minGap]);
  const throttled = (h: { external_symbol: string; recent: boolean }) => !!idxCode(h.external_symbol) && h.recent;
  const live = hs.filter((h) => !throttled(h));
  const symbols = [...new Set(live.map((h) => h.external_symbol))];
  const isGold = (s: string) => s in GOLD_BRANDS;
  const [rates, stocks, gold] = await Promise.all([
    Promise.all(symbols.filter((s) => !idxCode(s) && !isGold(s)).map(async (s) => [s, await fetchIdrRate(s)] as const)).then((r) => new Map(r)),
    fetchIdxPrices(symbols.flatMap((s) => idxCode(s) ?? [])),
    symbols.some(isGold) ? fetchGoldPrices() : new Map<string, { price: number; date: string }>(),
  ]);
  let updated = 0; const skipped: string[] = []; const failed: string[] = [];
  for (const h of live) {
    const code = idxCode(h.external_symbol);
    const rate = rates.get(h.external_symbol);
    const brand = isGold(h.external_symbol);
    const found = code ? stocks.get(code) : brand ? gold.get(h.external_symbol) : rate && { price: rate.rate, date: rate.date };
    if (!found) { failed.push(code ?? h.external_symbol); continue; }
    if (!(Number(h.units) > 0)) { skipped.push(h.id); continue; }
    const source = code ? "idx" : brand ? "emas" : "frankfurter";
    await q(
      `insert into investment_prices (holding_id, price, as_of, source) values ($1::uuid, $2, $3::date, $4)
       on conflict (holding_id, as_of) do update set price = excluded.price, source = excluded.source`,
      [h.id, unitPrice(found.price, Number(h.price_divisor)), found.date, source]);
    await q("update investment_holdings set price_synced_at = now() where id = $1::uuid", [h.id]);
    updated++;
  }
  return { updated, skipped: skipped.length, throttled: hs.length - live.length, failed: [...new Set(failed)], source: "frankfurter" };
});
