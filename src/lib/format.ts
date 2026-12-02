const idr = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const idrCompact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

/** Rp1.250.000 */
export function formatRupiah(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return idr.format(Number.isFinite(n) ? n : 0).replace(/\s/g, "");
}

/** 1,3 jt — untuk sumbu grafik */
export function formatCompact(value: number): string {
  return idrCompact.format(value).replace("rb", " rb").replace("jt", " jt").replace("M", " M");
}

export function formatDate(value: string | Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("id-ID", opts).format(new Date(value));
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

/** "2026-12" -> "Des 26" */
export function formatMonthLabel(ym: string, withYear = true) {
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", withYear ? { month: "short", year: "2-digit" } : { month: "short" }).format(new Date(y, m - 1, 1));
}

/** "2026-12-02" -> "2 Des" */
export function formatDayLabel(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(new Date(y, m - 1, d));
}

/** Membaca input nominal "1.250.000" / "1250000" -> 1250000 */
export function parseAmount(input: string): number {
  const digits = input.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

/** 1250000 -> "1.250.000" untuk input yang sedang diketik */
export function formatAmountInput(n: number): string {
  return n ? new Intl.NumberFormat("id-ID").format(n) : "";
}
