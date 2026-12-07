import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Trade = z.object({
  trade_type: z.enum(["buy", "sell", "dividend"]),
  units: z.number().positive().max(1e15).nullish(),
  price: z.number().min(0).max(1e13).nullish(),
  amount: z.number().positive().max(1e13).nullish(),   // total kotor; bila kosong = unit x harga
  fee: z.number().min(0).max(1e13).default(0),
  occurred_at: z.iso.datetime({ offset: true }).optional(),
  note: z.string().trim().max(300).nullish(),
  cash_account_id: z.uuid().nullish(),                // bila diisi, kas ikut bergerak (transfer / pemasukan)
  client_ref: z.uuid().nullish(),
});

export const GET = route<{ id: string }>(async ({ q, params }) => {
  const rows = await q(
    `select id, trade_type, units, price, amount, fee, occurred_at, note, transfer_id, transaction_id
       from investment_trades where holding_id = $1::uuid order by occurred_at desc, created_at desc limit 500`, [params.id]);
  return { rows };
});

/** Catat beli/jual/dividen. Posisi (unit, modal rata-rata) dihitung database; kas bergerak lewat transfer/pemasukan biasa bila rekening kas dipilih. */
export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const t = await body(req, Trade);
  const [h] = await q<{ account_id: string; name: string }>("select account_id, name from investment_holdings where id = $1::uuid", [params.id]);
  if (!h) throw new HttpError(404, "Aset tidak ditemukan.");
  const at = t.occurred_at ?? new Date().toISOString();

  if (t.client_ref) {
    const [dup] = await q("select id from investment_trades where client_ref = $1::uuid", [t.client_ref]);
    if (dup) return { id: (dup as { id: string }).id, duplicate: true };
  }
  let amount = t.amount ?? null;
  if (t.trade_type !== "dividend") {
    if (!t.units) throw new HttpError(400, "Isi jumlah unit.");
    if (amount == null) {
      if (t.price == null) throw new HttpError(400, "Isi harga per unit atau total.");
      amount = Math.round(t.units * t.price * 100) / 100;
    }
  }
  if (amount == null || amount <= 0) throw new HttpError(400, "Nominal harus lebih dari 0.");
  const price = t.price ?? (t.units ? Math.round((amount / t.units) * 10000) / 10000 : null);

  let transferId: string | null = null;
  let txId: string | null = null;
  if (t.cash_account_id) {
    if (t.cash_account_id === h.account_id) throw new HttpError(400, "Rekening kas harus berbeda dari rekening investasi.");
    if (t.trade_type === "buy") {
      [{ id: transferId }] = await q<{ id: string }>("select create_transfer($1::uuid, $2::uuid, $3::numeric, 0, $4::timestamptz, $5, $6, null, 'manual') as id",
        [t.cash_account_id, h.account_id, amount + t.fee, at, `Beli ${h.name}`, t.note ?? null]);
    } else if (t.trade_type === "sell") {
      if (amount - t.fee <= 0) throw new HttpError(400, "Biaya melebihi hasil penjualan.");
      [{ id: transferId }] = await q<{ id: string }>("select create_transfer($1::uuid, $2::uuid, $3::numeric, 0, $4::timestamptz, $5, $6, null, 'manual') as id",
        [h.account_id, t.cash_account_id, amount - t.fee, at, `Jual ${h.name}`, t.note ?? null]);
    } else {
      const [cat] = await q<{ id: string }>("select id from categories where kind = 'income' order by (lower(name) = 'investasi') desc, sort_order limit 1");
      const [tx] = await q<{ id: string }>(
        `insert into transactions (account_id, category_id, kind, amount, occurred_at, description, source)
         values ($1::uuid, $2::uuid, 'income', $3, $4::timestamptz, $5, 'manual') returning id`,
        [t.cash_account_id, cat?.id ?? null, amount, at, `Dividen ${h.name}`]);
      txId = tx.id;
    }
  }
  const [row] = await q<{ id: string }>(
    `insert into investment_trades (holding_id, trade_type, units, price, amount, fee, occurred_at, note, transfer_id, transaction_id, client_ref)
     values ($1::uuid, $2, $3, $4, $5, $6, $7::timestamptz, $8, $9::uuid, $10::uuid, $11::uuid) returning id`,
    [params.id, t.trade_type, t.trade_type === "dividend" ? null : t.units, t.trade_type === "dividend" ? null : price, amount, t.fee, at, t.note ?? null, transferId, txId, t.client_ref ?? null]);
  return row;
});
