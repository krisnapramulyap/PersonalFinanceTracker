import { HttpError, route } from "@/server/http";

export const runtime = "nodejs";

/** Batalkan satu impor: seluruh transaksi hasil impor itu dihapus, lalu catatan riwayatnya. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  const h = await q("select id from import_history where id = $1::uuid", [params.id]);
  if (!h.length) throw new HttpError(404, "Riwayat impor tidak ditemukan.");
  const removed = await q("delete from transactions where import_id = $1::uuid returning id", [params.id]);
  await q("delete from import_history where id = $1::uuid", [params.id]);
  return { removed: removed.length };
});
