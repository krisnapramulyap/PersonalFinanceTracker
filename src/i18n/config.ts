export const LOCALES = ["id", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "id";
export const LOCALE_COOKIE = "sft_lang";
export const LOCALE_LABEL: Record<Locale, string> = { id: "Bahasa Indonesia", en: "English" };
/** Tag BCP 47 untuk Intl (tanggal/angka) dan pengenalan suara. */
export const INTL_TAG: Record<Locale, string> = { id: "id-ID", en: "en-US" };
export const SPEECH_TAG: Record<Locale, string> = { id: "id-ID", en: "en-US" };

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);
export const normalizeLocale = (v: unknown): Locale => (isLocale(v) ? v : DEFAULT_LOCALE);
