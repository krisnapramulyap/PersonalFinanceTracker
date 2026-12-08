/** Parser & aturan murni untuk data pasar (Frankfurter v2: larik {date, base, quote, rate}). */
export interface Rate { date: string; base: string; quote: string; rate: number }

export const TROY_OUNCE_GRAMS = 31.1034768;

export function parseRates(json: unknown): Rate[] {
  if (!Array.isArray(json)) return [];
  const out: Rate[] = [];
  for (const r of json) {
    if (!r || typeof r !== "object") continue;
    const { date, base, quote, rate } = r as Record<string, unknown>;
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && typeof base === "string" && typeof quote === "string"
      && typeof rate === "number" && Number.isFinite(rate) && rate > 0) out.push({ date, base, quote, rate });
  }
  return out;
}

/** Harga per unit aset (IDR) = kurs ÷ pembagi, dibulatkan 4 desimal seperti kolom price. */
export function unitPrice(rate: number, divisor: number): number {
  return Math.round((rate / (divisor > 0 ? divisor : 1)) * 1e4) / 1e4;
}

/** Harga dianggap basi bila lebih dari `maxDays` hari kalender dari hari ini. */
export function isStale(asOf: string | null, today: string, maxDays = 4): boolean {
  if (!asOf) return true;
  const d = (Date.parse(today + "T00:00:00Z") - Date.parse(asOf + "T00:00:00Z")) / 86400000;
  return d > maxDays;
}
