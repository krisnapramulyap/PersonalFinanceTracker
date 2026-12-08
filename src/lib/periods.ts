import type { MsgKey } from "@/i18n/messages";
import { diffDays, periodFor, type PeriodConfig } from "./financial-period";

export type PeriodKey = "today" | "week" | "month" | "year" | "custom";

export const PERIOD_LABELS: Record<PeriodKey, MsgKey> = {
  today: "period.today",
  week: "period.week",
  month: "period.month",
  year: "period.year",
  custom: "period.custom",
};

export interface DateRange {
  start: Date; // inklusif
  end: Date; // eksklusif
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const localDate = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(y, m - 1, d); };

/** Periode keuangan pengguna (bulan kalender / gajian) yang memuat `now`; `back` = berapa periode ke belakang. */
export function financialRange(cfg: PeriodConfig, now = new Date(), back = 0): DateRange {
  let p = periodFor(toDateInput(now), cfg);
  for (let i = 0; i < back; i++) p = periodFor(prevDay(p.start), cfg);
  return { start: localDate(p.start), end: localDate(p.nextStart) };
}
function prevDay(ymd: string) { const d = localDate(ymd); d.setDate(d.getDate() - 1); return toDateInput(d); }

/** Label `YYYY-MM` anggaran yang sedang berjalan: bulan tempat periode yang memuat `now` dimulai. */
export const currentBudgetMonth = (cfg: PeriodConfig, now = new Date()) => periodFor(toDateInput(now), cfg).start.slice(0, 7);

/** Perkiraan belanja sampai akhir periode; null bila di luar periode atau baru berjalan kurang dari 3 hari. */
export function projectSpend(spent: number, today: string, p: { start: string; end: string; days: number }): number | null {
  if (today < p.start || today > p.end) return null;
  const elapsed = diffDays(p.start, today) + 1;
  return elapsed >= 3 ? (spent / elapsed) * p.days : null;
}

/** Kunci label "bulan ini" menurut mode periode (gajian → "Periode gajian"). */
export const periodLabelKey = (key: PeriodKey, cfg?: PeriodConfig | null): MsgKey => (key === "month" && cfg?.mode === "payday" ? "period.payday" : PERIOD_LABELS[key]);

/** Rentang periode berdasarkan zona waktu perangkat pengguna. Minggu dimulai hari Senin. `cfg` (gajian) hanya memengaruhi "month". */
export function getRange(key: PeriodKey, custom?: { from: string; to: string }, now = new Date(), cfg?: PeriodConfig | null): DateRange {
  if (key === "month" && cfg?.mode === "payday") return financialRange(cfg, now);
  const today = startOfDay(now);
  switch (key) {
    case "today":
      return { start: today, end: addDays(today, 1) };
    case "week": {
      const dow = (today.getDay() + 6) % 7; // Senin = 0
      const start = addDays(today, -dow);
      return { start, end: addDays(start, 7) };
    }
    case "year":
      return { start: new Date(now.getFullYear(), 0, 1), end: new Date(now.getFullYear() + 1, 0, 1) };
    case "custom": {
      if (custom?.from && custom?.to) {
        const [fy, fm, fd] = custom.from.split("-").map(Number);
        const [ty, tm, td] = custom.to.split("-").map(Number);
        const start = new Date(fy, fm - 1, fd);
        const end = addDays(new Date(ty, tm - 1, td), 1);
        return end > start ? { start, end } : { start: end, end: addDays(start, 1) };
      }
      return getRange("month", undefined, now, cfg);
    }
    case "month":
    default:
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
  }
}

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";

/** Date -> "YYYY-MM-DD" (lokal) */
export function toDateInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Date -> "HH:mm" (lokal) */
export function toTimeInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
