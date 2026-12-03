import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1, "Nama Pocket wajib diisi").max(60).optional(),
  icon: z.string().max(40).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid").optional(),
  target_amount: z.number().positive().max(999_999_999_999).nullable().optional(),
});

/** Detail Pocket + riwayat pergerakan (terbaru dulu). */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [pocket] = await q(
    `select id, account_id, name, icon, color, target_amount, status, balance from pocket_balances where id = $1::uuid`, [params.id]);
  if (!pocket) throw new HttpError(404, "Pocket tidak ditemukan.");
  const movements = await q(
    `select m.id, m.movement_type, m.amount, m.description, m.created_at, m.transaction_id, m.reservation_id, t.description as tx_description
       from pocket_movements m left join transactions t on t.id = m.transaction_id
      where m.pocket_id = $1::uuid order by m.created_at desc, m.id limit 100`, [params.id]);
  return { pocket, movements };
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  try {
    const rows = await q(`update pockets set ${sets} where id = $1::uuid and status = 'active' returning id`, [params.id, ...keys.map((k) => p[k])]);
    if (!rows.length) throw new HttpError(404, "Pocket tidak ditemukan.");
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama Pocket sudah dipakai di rekening ini.");
    throw e;
  }
  return { ok: true };
});

/** Hapus: saldo harus nol, atau ?release=1 untuk melepaskan saldonya ke "belum dialokasikan". */
export const DELETE = route<{ id: string }>(async ({ req, q, params }) => {
  const [r] = await q<{ result: string }>("select delete_pocket($1::uuid, $2::boolean) as result", [params.id, query(req).get("release") === "1"]);
  return r;
});
