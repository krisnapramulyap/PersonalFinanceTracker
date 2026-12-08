import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";
import { dailyAllowance, periodForLabel, prevLabel, type PeriodConfig } from "@/lib/financial-period";

export const runtime = "nodejs";

const Month = z.string().regex(/^\d{4}-\d{2}$/, "Bulan tidak valid");

/**
 * Progres anggaran satu periode. ?month=YYYY-MM&tz=Asia/Jakarta
 * Label bulan = bulan tempat periode dimulai. Mode bulan kalender tanpa rollover memakai fungsi lama (perilaku tidak berubah).
 */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const m = Month.safeParse(sp.get("month"));
  if (!m.success) throw new HttpError(400, "Parameter bulan tidak valid.");
  const tz = sp.get("tz") || "Asia/Jakarta";
  try {
    const [pf] = await q<{ period_mode: "month" | "payday"; payday_day: number | null; budget_rollover: boolean }>("select period_mode, payday_day, budget_rollover from profiles limit 1");
    const cfg: PeriodConfig = { mode: pf?.period_mode ?? "month", paydayDay: pf?.payday_day ?? undefined };
    const rollover = !!pf?.budget_rollover;
    const cur = periodForLabel(m.data, cfg);
    let data: Record<string, unknown>;
    if (cfg.mode === "month" && !rollover) {
      const [r] = await q<{ d: Record<string, unknown> }>("select budget_progress($1::date, $2) as d", [`${m.data}-01`, tz]);
      data = r.d;
    } else {
      const pl = prevLabel(m.data);
      const prev = periodForLabel(pl, cfg);
      const [r] = await q<{ d: Record<string, unknown> }>(
        "select budget_progress_window($1::date, $2::date, $3::date, $4::date, $5::date, $6::date, $7, $8) as d",
        [`${m.data}-01`, cur.start, cur.nextStart, `${pl}-01`, prev.start, prev.nextStart, rollover, tz]);
      data = r.d;
    }
    const [{ today }] = await q<{ today: string }>("select to_char((now() at time zone $1)::date, 'YYYY-MM-DD') as today", [tz]);
    const daily = today >= cur.start && today <= cur.end ? dailyAllowance(Number(data.total_budget), Number(data.total_spent), today, cur) : null;
    return { ...data, period: { mode: cfg.mode, start: cur.start, end: cur.end, days: cur.days, rollover }, daily };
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
