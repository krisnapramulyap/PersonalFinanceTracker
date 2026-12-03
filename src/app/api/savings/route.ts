import { z } from "zod";
import { body, query, route } from "@/server/http";

export const runtime = "nodejs";

const Goal = z.object({
  name: z.string().trim().min(1, "Nama target wajib diisi").max(80),
  target_amount: z.number().positive("Target harus lebih dari 0").max(1e13),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  account_id: z.string().uuid().nullable().optional(),
  icon: z.string().max(40).default("piggy-bank"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#059669"),
});

/** Daftar target tabungan + progres. ?archived=1 untuk yang diarsipkan. */
export const GET = route(async ({ req, q }) => {
  const archived = query(req).get("archived") === "1";
  return {
    rows: await q(
      `select p.id, p.name, p.target_amount, p.target_date, p.account_id, a.name as account_name, p.icon, p.color,
              p.is_archived, p.saved_amount, p.progress_pct
         from savings_goal_progress p left join accounts a on a.id = p.account_id
        where p.is_archived = $1 order by p.created_at desc limit 200`, [archived]),
  };
});

export const POST = route(async ({ req, q }) => {
  const g = await body(req, Goal);
  const [row] = await q<{ id: string }>(
    `insert into savings_goals (name, target_amount, target_date, account_id, icon, color)
     values ($1, $2, $3::date, $4::uuid, $5, $6) returning id`,
    [g.name, g.target_amount, g.target_date ?? null, g.account_id ?? null, g.icon, g.color]);
  return row;
});
