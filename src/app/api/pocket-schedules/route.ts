import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Create = z.object({
  pocket_id: z.uuid(),
  amount: z.number().positive().max(999_999_999_999),
  period: z.enum(["weekly", "monthly"]),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  on_short: z.enum(["wait", "skip"]).default("wait"),
});

/** Jadwal alokasi otomatis. ?account= membatasi pada satu rekening. */
export const GET = route(async ({ req, q }) => {
  const account = query(req).get("account");
  if (account && !/^[0-9a-f-]{36}$/i.test(account)) throw new HttpError(400, "Parameter filter tidak valid.");
  const rows = await q(
    `select s.id, s.pocket_id, pk.name as pocket_name, pk.color as pocket_color, pk.icon as pocket_icon, pk.account_id, s.amount, s.period,
            s.next_run_date, s.on_short, s.is_active, s.last_run_date, s.last_status
       from pocket_schedules s join pockets pk on pk.id = s.pocket_id
      where pk.status = 'active' and ($1::uuid is null or pk.account_id = $1::uuid)
      order by s.created_at`, [account]);
  return { schedules: rows };
});

export const POST = route(async ({ req, q }) => {
  const b = await body(req, Create);
  const [pk] = await q("select id from pockets where id = $1::uuid and status = 'active'", [b.pocket_id]);
  if (!pk) throw new HttpError(404, "Pocket tidak ditemukan.");
  const [r] = await q<{ id: string }>(
    "insert into pocket_schedules (pocket_id, amount, period, next_run_date, on_short) values ($1::uuid, $2, $3, $4::date, $5) returning id",
    [b.pocket_id, b.amount, b.period, b.start_date, b.on_short]);
  return r;
});
