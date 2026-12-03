import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(50),
  icon: z.string().max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid"),
});

/** Jumlah transaksi yang memakai kategori (untuk peringatan sebelum menghapus). */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [r] = await q<{ n: number }>("select count(*)::int as n from transactions where category_id = $1::uuid", [params.id]);
  return { count: r.n };
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const c = await body(req, Patch);
  try {
    const rows = await q("update categories set name = $2, icon = $3, color = $4 where id = $1::uuid returning id", [params.id, c.name, c.icon, c.color]);
    if (!rows.length) throw new HttpError(404, "Kategori tidak ditemukan.");
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama kategori sudah dipakai.");
    throw e;
  }
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from categories where id = $1::uuid", [params.id]);
  return { ok: true };
});
