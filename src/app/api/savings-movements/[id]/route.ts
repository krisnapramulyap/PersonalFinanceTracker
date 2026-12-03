import { HttpError, route } from "@/server/http";

export const runtime = "nodejs";

/** Batalkan satu setoran/penarikan, selama dana terkumpul tidak menjadi negatif. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  const rows = await q<{ goal_id: string }>("delete from savings_movements where id = $1::uuid returning goal_id", [params.id]);
  if (!rows.length) throw new HttpError(404, "Data tidak ditemukan.");
  const [p] = await q<{ saved_amount: number }>("select saved_amount from savings_goal_progress where id = $1::uuid", [rows[0].goal_id]);
  if (p && Number(p.saved_amount) < 0) throw new HttpError(400, "Tidak bisa dibatalkan: penarikan setelahnya akan melebihi dana terkumpul.");
  return { ok: true };
});
