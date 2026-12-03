import type { Locale } from "./config";
import { DEFAULT_LOCALE } from "./config";
import { MESSAGES, type MsgKey } from "./messages";

export type Vars = Record<string, string | number>;

/**
 * Menerjemahkan kunci. `{nama}` diganti dari vars. Bentuk jamak: "satu|banyak" dipilih lewat vars.n
 * (n === 1 → bagian pertama). Kunci tak dikenal dikembalikan apa adanya agar kelihatan saat uji.
 */
export function translate(locale: Locale, key: MsgKey, vars?: Vars): string {
  let s: string = MESSAGES[locale]?.[key] ?? MESSAGES[DEFAULT_LOCALE][key] ?? key;
  if (vars && s.includes("|") && typeof vars.n === "number") {
    const parts = s.split("|");
    s = Number(vars.n) === 1 ? parts[0] : parts[1] ?? parts[0];
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  return s;
}

export type TFn = (key: MsgKey, vars?: Vars) => string;
export const makeT = (locale: Locale): TFn => (key, vars) => translate(locale, key, vars);
