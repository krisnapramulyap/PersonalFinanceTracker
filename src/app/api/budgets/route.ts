import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Month = z.string().regex(/^\d{4}-\d{2}$/, "Bulan tidak valid");

/** Progres anggaran satu bulan. ?month=YYYY-MM&tz=Asia/Jakarta */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const m = Month.safeParse(sp.get("month"));
  if (!m.success) throw new HttpError(400, "Parameter bulan tidak valid.");
  try {
    const [r] = await q<{ d: unknown }>("select budget_progress($1::date, $2) as d", [`${m.data}-01`, sp.get("tz") || "Asia/Jakarta"]);
    return r.d;
  } catch (e) {
    if ((e as { code?: string }).code === "22023") throw new HttpError(400, "Zona waktu tidak valid.");
    throw e;
  }
});

const Upsert = z.object({
  category_id: z.string().uuid(),
  month: Month,
  amount: z.number().positive("Nominal anggaran harus lebih dari 0").max(1e13),
});

/** Buat atau ubah anggaran (satu per kategori per bulan). */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Upsert);
  const [row] = await q<{ id: string }>(
    `insert into budgets (category_id, month, amount) values ($1::uuid, $2::date, $3)
     on conflict (user_id, category_id, month) do update set amount = excluded.amount returning id`,
    [b.category_id, `${b.month}-01`, b.amount]);
  return row;
});
