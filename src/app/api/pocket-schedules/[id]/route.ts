import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Patch = z.object({
  amount: z.number().positive().max(999_999_999_999).optional(),
  period: z.enum(["weekly", "monthly"]).optional(),
  next_run_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid").optional(),
  on_short: z.enum(["wait", "skip"]).optional(),
  is_active: z.boolean().optional(),
});

export const PATCH = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Patch);
  const keys = Object.keys(p) as (keyof typeof p)[];
  if (!keys.length) throw new HttpError(400, "Tidak ada perubahan.");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await q(`update pocket_schedules set ${sets}${p.is_active ? ", last_status = null" : ""} where id = $1::uuid returning id`, [params.id, ...keys.map((k) => p[k])]);
  if (!rows.length) throw new HttpError(404, "Jadwal tidak ditemukan.");
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  const rows = await q("delete from pocket_schedules where id = $1::uuid returning id", [params.id]);
  if (!rows.length) throw new HttpError(404, "Jadwal tidak ditemukan.");
  return { ok: true };
});
