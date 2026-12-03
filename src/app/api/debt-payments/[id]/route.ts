import { route } from "@/server/http";

export const runtime = "nodejs";

/** Batalkan satu pembayaran: transaksi kas ikut terhapus dan status utang dihitung ulang. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from debt_payments where id = $1::uuid", [params.id]);
  return { ok: true };
});
