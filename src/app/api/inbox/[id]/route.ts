import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({ status: z.enum(["dismissed", "pending"]) });

/** Abaikan item (atau kembalikan ke tertunda). Item yang sudah menjadi transaksi tidak diubah di sini. */
export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const d = await body(req, Patch);
  const rows = await q("update inbox_items set status = $2 where id = $1::uuid and status <> 'accepted' returning id", [params.id, d.status]);
  if (!rows.length) throw new HttpError(404, "Item kotak masuk tidak ditemukan.");
  return { ok: true };
});
