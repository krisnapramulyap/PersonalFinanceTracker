import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  target_amount: z.number().positive().max(1e13).optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  account_id: z.string().uuid().nullable().optional(),
  icon: z.string().max(40).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  is_archived: z.boolean().optional(),
});

export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [goal] = await q(
    `select p.id, p.name, p.target_amount, p.target_date, p.account_id, a.name as account_name, p.icon, p.color,
            p.is_archived, p.saved_amount, p.progress_pct
       from savings_goal_progress p left join accounts a on a.id = p.account_id where p.id = $1::uuid`, [params.id]);
  if (!goal) throw new HttpError(404, "Target tidak ditemukan.");
  const moves = await q(
    "select id, kind, amount, occurred_at, note from savings_movements where goal_id = $1::uuid order by occurred_at desc, created_at desc limit 200", [params.id]);
  return { goal, moves };
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await q(`update savings_goals set ${sets} where id = $1::uuid returning id`, [params.id, ...keys.map((k) => p[k])]);
  if (!rows.length) throw new HttpError(404, "Target tidak ditemukan.");
  return { ok: true };
});

/** Menghapus target menghapus riwayat setorannya. Saldo rekening tidak berubah (tabungan hanya alokasi). */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from savings_goals where id = $1::uuid", [params.id]);
  return { ok: true };
});
