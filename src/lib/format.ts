import { INTL_TAG, type Locale } from "@/i18n/config";

/** Bahasa format aktif (diatur I18nProvider di klien, atau eksplisit lewat argumen `locale` di server). */
let current: Locale = "id";
export const setFormatLocale = (l: Locale) => { current = l; };
export const getFormatLocale = () => current;
const tag = (l?: Locale) => INTL_TAG[l ?? current];

/** Mode "sembunyikan nominal": seluruh angka Rupiah di layar diganti topeng. Diatur AppShell (klien); di server selalu false. */
let hidden = false;
export const MASK = "Rp•••";
export const setAmountsHidden = (v: boolean) => { hidden = v; };
export const areAmountsHidden = () => hidden;

/** id: Rp1.250.000 — en: Rp1,250,000 (mata uang tetap Rupiah). Menjadi "Rp•••" saat nominal disembunyikan. */
export function formatRupiah(value: number | string | null | undefined, locale?: Locale): string {
  return hidden ? MASK : formatRupiahRaw(value, locale);
}

/** Selalu menampilkan angka asli (untuk ekspor PDF yang memang diminta pengguna). */
export function formatRupiahRaw(value: number | string | null | undefined, locale?: Locale): string {
  const n = Number(value ?? 0);
  const out = new Intl.NumberFormat(tag(locale), { style: "currency", currency: "IDR", maximumFractionDigits: 0, currencyDisplay: "narrowSymbol" })
    .format(Number.isFinite(n) ? n : 0).replace(/\s/g, "");
  return out.replace(/^(-?)IDR/, "$1Rp").replace(/^(-?)Rp?(?=\d)/, "$1Rp");
}

/** id: 1,3 jt — en: 1.3M — untuk sumbu grafik */
export function formatCompact(value: number, locale?: Locale): string {
  if (hidden) return "•••";
  const l = locale ?? current;
  const out = new Intl.NumberFormat(tag(l), { notation: "compact", maximumFractionDigits: 1 }).format(value);
  return l === "id" ? out.replace(/(\d)\s*(rb|jt|M|T)\b/, "$1 $2") : out;
}

export function formatDate(value: string | Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat(tag(), opts).format(new Date(value));
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat(tag(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

/** "2026-12" -> "Des 26" / "Dec 26" */
export function formatMonthLabel(ym: string, withYear = true) {
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(), withYear ? { month: "short", year: "2-digit" } : { month: "short" }).format(new Date(y, m - 1, 1));
}

/** "2026-12-02" -> "2 Des" / "Dec 2" */
export function formatDayLabel(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(), { day: "numeric", month: "short" }).format(new Date(y, m - 1, d));
}

/** Membaca input nominal "1.250.000" / "1250000" -> 1250000 */
export function parseAmount(input: string): number {
  const digits = input.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

/** 1250000 -> "1.250.000" untuk input yang sedang diketik */
export function formatAmountInput(n: number): string {
  return n ? new Intl.NumberFormat(tag()).format(n) : "";
}
