import { findAmounts } from "./amount";

/**
 * Pilih alternatif terbaik dari hasil pengenalan: umumnya yang pertama (paling yakin), tetapi bila yang pertama tidak memuat nominal
 * sedangkan alternatif lain memuatnya ("lima puluh ribu" terdengar sebagai "lima puluh rebu"), pakai yang memuat nominal.
 */
export function bestAlternative(alts: string[]): string {
  const clean = alts.map((a) => a.trim()).filter(Boolean);
  if (!clean.length) return "";
  return clean.find((a) => findAmounts(a).length > 0) ?? clean[0];
}
