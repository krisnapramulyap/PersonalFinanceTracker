import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Row = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(["buy", "sell", "dividend"]),
  name: z.string().trim().min(1).max(80),
  symbol: z.string().trim().max(20).nullish(),
  units: z.number().positive().max(1e15).nullish(),
  price: z.number().min(0).max(1e13).nullish(),
  amount: z.number().positive().max(1e13).nullish(),
  fee: z.number().min(0).max(1e13).default(0),
});
const Import = z.object({ account_id: z.uuid(), rows: z.array(Row).min(1).max(500) });

/**
 * Impor transaksi dari berkas broker (CSV yang sudah dipetakan klien). Tanpa pergerakan kas (riwayat/pembukuan posisi saja);
 * aset dicari berdasarkan nama atau dibuat. Baris yang sama persis (aset, tanggal, jenis, unit, harga) dilewati.
 * Seluruh impor dibatalkan bila ada baris yang tidak valid (mis. jual melebihi unit).
 */
export const POST = route(async ({ req, q }) => {
  const { account_id, rows } = await body(req, Import);
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  let added = 0, skipped = 0;
  const cache = new Map<string, string>();
  for (const r of sorted) {
    const key = r.name.toLowerCase();
    let hid = cache.get(key);
    if (!hid) {
      const [ex] = await q<{ id: string }>("select id from investment_holdings where account_id = $1::uuid and lower(name) = $2", [account_id, key]);
      hid = ex?.id ?? (await q<{ id: string }>(
        "insert into investment_holdings (account_id, name, symbol) values ($1::uuid, $2, $3) returning id", [account_id, r.name, r.symbol || null]))[0].id;
      cache.set(key, hid);
    }
    let amount = r.amount ?? null;
    if (r.type !== "dividend") {
      if (!r.units) throw new HttpError(400, "Ada baris beli/jual tanpa jumlah unit.");
      if (amount == null) amount = Math.round(r.units * (r.price ?? 0) * 100) / 100;
    }
    if (!amount || amount <= 0) throw new HttpError(400, "Ada baris dengan nominal 0 atau kosong.");
    const price = r.type === "dividend" ? null : r.price ?? (r.units ? Math.round((amount / r.units) * 10000) / 10000 : null);
    const [dup] = await q(
      `select 1 from investment_trades where holding_id = $1::uuid and trade_type = $2 and occurred_at::date = $3::date
          and coalesce(units, 0) = coalesce($4::numeric, 0) and amount = $5::numeric limit 1`,
      [hid, r.type, r.date, r.type === "dividend" ? null : r.units, amount]);
    if (dup) { skipped++; continue; }
    await q(
      `insert into investment_trades (holding_id, trade_type, units, price, amount, fee, occurred_at)
       values ($1::uuid, $2, $3, $4, $5, $6, ($7::date + time '12:00')::timestamptz)`,
      [hid, r.type, r.type === "dividend" ? null : r.units, price, amount, r.fee, r.date]);
    added++;
  }
  return { added, skipped };
});
