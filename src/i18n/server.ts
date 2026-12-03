import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, normalizeLocale, type Locale } from "./config";
import { makeT } from "./translate";

/** Bahasa permintaan saat ini (cookie sft_lang; default Indonesia). */
export async function getLocale(): Promise<Locale> {
  return normalizeLocale((await cookies()).get(LOCALE_COOKIE)?.value);
}
export async function getT() {
  const locale = await getLocale();
  return { locale, t: makeT(locale) };
}

import { withOwner } from "@/server/db";
import { DEFAULT_LOCALE as _D, isLocale } from "./config";

export async function setLocaleCookie(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
}

/**
 * Dipanggil setelah masuk/daftar. Bila pengguna sudah memilih bahasa di perangkat ini (cookie), pilihan itu
 * disimpan ke profil; bila belum, bahasa dari profil dipakai (sinkron antar perangkat).
 */
export async function syncLocaleAfterAuth(userId: string): Promise<Locale> {
  const raw = (await cookies()).get(LOCALE_COOKIE)?.value;
  const chosen = isLocale(raw) ? raw : null;
  const locale = await withOwner(async (q) => {
    let lang: Locale;
    if (chosen) { await q("update profiles set language = $2 where id = $1", [userId, chosen]); lang = chosen; }
    else {
      const r = await q<{ language: string }>("select language from profiles where id = $1", [userId]);
      lang = isLocale(r[0]?.language) ? r[0].language : _D;
    }
    await q("select public.localize_defaults_for($1, $2)", [userId, lang]);
    return lang;
  });
  await setLocaleCookie(locale);
  return locale;
}
