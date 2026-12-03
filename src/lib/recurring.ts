import type { MsgKey } from "@/i18n/messages";
import type { TFn } from "@/i18n/translate";
import { toDateInput } from "@/lib/periods";

export const BILL_TYPE_LABEL: Record<string, MsgKey> = {
  vehicle_loan: "bill.vehicle_loan", mortgage: "bill.mortgage", credit_card: "bill.credit_card", electricity: "bill.electricity",
  water: "bill.water", internet: "bill.internet", phone: "bill.phone", other: "bill.other",
};
export const BILL_TYPE_ICON: Record<string, string> = {
  vehicle_loan: "car", mortgage: "house", credit_card: "credit-card", electricity: "zap",
  water: "droplets", internet: "wifi", phone: "phone", other: "receipt",
};

export const FREQ_LABEL: Record<string, MsgKey> = { once: "freq.once", weekly: "freq.weekly", monthly: "freq.monthly", yearly: "freq.yearly" };
export const PERIOD_LABEL: Record<string, MsgKey> = { weekly: "freq.weekly", monthly: "freq.monthly", yearly: "freq.yearly" };
/** Satuan untuk "Rp x / bulan". */
export const PERIOD_UNIT: Record<string, MsgKey> = { weekly: "freq.weekly.lc", monthly: "freq.monthly.lc", yearly: "freq.yearly.lc" };

/** Selisih hari kalender (tanggal "YYYY-MM-DD" − hari ini, zona waktu perangkat). */
export function daysUntil(ymd: string, today = toDateInput(new Date())): number {
  const [y1, m1, d1] = ymd.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}

export type DueTone = "late" | "soon" | "ok";

/** Label jatuh tempo yang mudah dipahami + warna peringatan. */
export function dueInfo(t: TFn, ymd: string | null | undefined, remind = 3): { label: string; tone: DueTone } | null {
  if (!ymd) return null;
  const d = daysUntil(ymd);
  if (d < 0) return { label: t("due.late", { n: -d }), tone: "late" };
  if (d === 0) return { label: t("due.today"), tone: "soon" };
  if (d === 1) return { label: t("due.tomorrow"), tone: "soon" };
  return { label: t("due.in", { n: d }), tone: d <= remind ? "soon" : "ok" };
}

export const TONE_CLASS: Record<DueTone, string> = {
  late: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  soon: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
  ok: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

/** Setara per bulan / per tahun, untuk total langganan. */
export function monthlyEquivalent(amount: number, period: string): number {
  return period === "weekly" ? (amount * 52) / 12 : period === "yearly" ? amount / 12 : amount;
}
export const yearlyEquivalent = (amount: number, period: string) => monthlyEquivalent(amount, period) * 12;
