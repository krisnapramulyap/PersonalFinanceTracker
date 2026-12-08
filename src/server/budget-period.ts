import "server-only";
import { addDays, periodFor, periodForLabel, prevLabel, type FinancialPeriod, type PeriodConfig } from "@/lib/financial-period";
import type { Q } from "./db";

export interface PeriodPrefs { cfg: PeriodConfig; rollover: boolean }

/** Preferensi periode pengguna (default: bulan kalender, tanpa rollover). Satu sumber untuk Anggaran, Insight, dan Asisten AI. */
export async function loadPeriodPrefs(q: Q): Promise<PeriodPrefs> {
  const [pf] = await q<{ period_mode: "month" | "payday"; payday_day: number | null; budget_rollover: boolean }>("select period_mode, payday_day, budget_rollover from profiles limit 1");
  return { cfg: { mode: pf?.period_mode ?? "month", paydayDay: pf?.payday_day ?? undefined }, rollover: !!pf?.budget_rollover };
}

/** Tanggal hari ini menurut zona waktu pengguna (YYYY-MM-DD). */
export async function todayIn(q: Q, tz: string): Promise<string> {
  const [{ today }] = await q<{ today: string }>("select to_char((now() at time zone $1)::date, 'YYYY-MM-DD') as today", [tz]);
  return today;
}

/** Periode saat ini, sebelumnya, dan label bulan anggarannya (bulan tempat periode dimulai). */
export function periodsAround(today: string, cfg: PeriodConfig) {
  const cur = periodFor(today, cfg);
  const prev = periodFor(addDays(cur.start, -1), cfg);
  return { cur, prev, label: cur.start.slice(0, 7) };
}

/** Progres anggaran untuk label bulan; bulan kalender tanpa rollover memakai fungsi lama (perilaku tidak berubah). */
export async function budgetProgressFor(q: Q, label: string, tz: string, prefs: PeriodPrefs): Promise<{ data: Record<string, unknown>; period: FinancialPeriod }> {
  const { cfg, rollover } = prefs;
  const cur = periodForLabel(label, cfg);
  if (cfg.mode === "month" && !rollover) {
    const [r] = await q<{ d: Record<string, unknown> }>("select budget_progress($1::date, $2) as d", [`${label}-01`, tz]);
    return { data: r.d, period: cur };
  }
  const pl = prevLabel(label);
  const prev = periodForLabel(pl, cfg);
  const [r] = await q<{ d: Record<string, unknown> }>(
    "select budget_progress_window($1::date, $2::date, $3::date, $4::date, $5::date, $6::date, $7, $8) as d",
    [`${label}-01`, cur.start, cur.nextStart, `${pl}-01`, prev.start, prev.nextStart, rollover, tz]);
  return { data: r.d, period: cur };
}
