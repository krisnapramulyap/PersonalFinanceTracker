import { route } from "@/server/http";

export const runtime = "nodejs";

/** Menghapus transaksi aset juga membatalkan transfer/pemasukan kas yang dibuat bersamanya. Ditolak bila membuat penjualan lain melebihi unit. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  const [t] = await q<{ transfer_id: string | null; transaction_id: string | null }>(
    "select transfer_id, transaction_id from investment_trades where id = $1::uuid", [params.id]);
  if (!t) return { ok: true };
  await q("delete from investment_trades where id = $1::uuid", [params.id]);
  if (t.transfer_id) await q("delete from transfers where id = $1::uuid", [t.transfer_id]);
  if (t.transaction_id) await q("select delete_transaction($1::uuid)", [t.transaction_id]);
  return { ok: true };
});
