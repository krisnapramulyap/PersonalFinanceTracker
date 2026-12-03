import clsx, { type ClassValue } from "clsx";
import { getFormatLocale } from "@/lib/format";
import { makeT } from "@/i18n/translate";

export const cn = (...inputs: ClassValue[]) => clsx(inputs);

/** UUID untuk idempotensi penyimpanan (mencegah transaksi ganda saat tombol ditekan 2x). */
export const newClientRef = () => crypto.randomUUID();

/** Pesan galat yang ramah pengguna (pesan dari server sudah sesuai bahasa aktif lewat cookie sft_lang). */
export function friendlyError(err: unknown): string {
  const e = err as { message?: string; code?: string } | null;
  const t = makeT(getFormatLocale());
  if (!e) return t("common.error");
  if (e.message?.includes("Failed to fetch")) return t("common.networkError");
  return e.message ?? t("common.error");
}
