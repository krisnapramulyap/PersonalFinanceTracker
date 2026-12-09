import "server-only";
import type { Q } from "./db";
import { HttpError } from "./http";

export interface AccountFx { currency: string; initialRate: number }

/** Mata uang asing rekening (null bila rekening memakai mata uang dasar IDR). */
export async function accountFx(q: Q, accountId: string): Promise<AccountFx | null> {
  const [r] = await q<{ currency: string; initial_rate: string }>("select currency, initial_rate from account_currency where account_id = $1::uuid", [accountId]);
  return r ? { currency: r.currency, initialRate: Number(r.initial_rate) } : null;
}

/** Petunjuk kurs untuk transaksi yang dibuat di sesi ini (dipakai trigger transaksi_fx_default, termasuk biaya admin transfer). */
export async function hintRates(q: Q, rates: Record<string, number>): Promise<void> {
  await q("select set_config('app.fx_rates', $1, true)", [JSON.stringify(rates)]);
}

/** Simpan nilai asli persis + kurs beku untuk satu transaksi di rekening asing. */
export async function setTransactionFx(q: Q, txId: string, currency: string, native: number, rate: number): Promise<void> {
  if (!(native > 0) || !(rate > 0)) throw new HttpError(400, "Kurs dan nominal harus lebih dari 0.");
  await q(
    `insert into transaction_fx (transaction_id, currency, original_amount, fx_rate) values ($1::uuid, $2, $3::numeric, $4::numeric)
     on conflict (transaction_id) do update set currency = excluded.currency, original_amount = excluded.original_amount, fx_rate = excluded.fx_rate`,
    [txId, currency, native, rate]);
}
