/** Multi-mata uang tahap 1: mata uang dasar tetap IDR; rekening boleh bermata uang asing dengan kurs yang dibekukan per transaksi. */
export const BASE_CURRENCY = "IDR";
export const FOREIGN_CURRENCIES = ["USD", "SGD", "MYR", "EUR", "JPY", "SAR"] as const;
export type ForeignCurrency = (typeof FOREIGN_CURRENCIES)[number];

export const isForeign = (c: string | null | undefined): c is ForeignCurrency => !!c && (FOREIGN_CURRENCIES as readonly string[]).includes(c);

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Nilai dasar (IDR) dari nominal asing pada kurs tertentu, dibulatkan 2 desimal. */
export function toBase(native: number, rate: number): number { return r2(native * rate); }

/** Kurs implisit dari nilai dasar dan nominal asing (mis. transfer IDR → USD). */
export function impliedRate(base: number, native: number): number {
  if (!(native > 0) || !(base > 0)) return 0;
  return Math.round((base / native) * 1e8) / 1e8;
}

/** Penjelasan nominal transaksi asing: "USD 12,50 @ 16.500 ≈ Rp206.250". Mata uang tanpa pecahan (JPY) tampil bulat. */
export function formatForeign(value: number | string, currency: string, locale = "id-ID"): string {
  const n = Number(value);
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "code" }).format(Number.isFinite(n) ? n : 0).replace(/\s/g, " ");
  } catch { return `${currency} ${n}`; }
}

/** Kurs untuk ditampilkan/diisi ke kolom (format Indonesia, maks 4 desimal): 16250.5 → "16.250,5". Dapat dibaca kembali oleh parseRate. */
export function formatRate(rate: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4, useGrouping: true }).format(rate);
}

/** Baca kurs dari input pengguna ("16.500" id, "16500.5", "16,500.5"). null bila tidak sah/<=0. */
export function parseRate(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, "");
  if (!s) return null;
  let t = s;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) t = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) t = s.replace(/,/g, "");
  else t = s.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n < 1e9 ? n : null;
}
