"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Languages } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { LOCALES, LOCALE_LABEL, type Locale } from "@/i18n/config";
import { useLocale, useT } from "@/i18n/provider";
import { cn, friendlyError } from "@/lib/utils";

/** Pilihan bahasa. `compact` = dua tombol kecil (halaman masuk); biasa = kartu pilihan (pengaturan). */
export function LanguageSwitcher({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const locale = useLocale();
  const t = useT();
  const [busy, setBusy] = useState<Locale | null>(null);

  async function choose(lang: Locale) {
    if (lang === locale || busy) return;
    setBusy(lang);
    try {
      await api("/api/lang", { body: { lang } });
      router.refresh(); // render ulang dengan bahasa baru (cookie sudah terpasang)
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(null);
  }

  if (compact) {
    return (
      <div className="flex items-center gap-1 text-xs" role="group" aria-label={t("common.language")}>
        <Languages className="h-3.5 w-3.5 text-slate-400" aria-hidden />
        {LOCALES.map((l) => (
          <button key={l} onClick={() => choose(l)} aria-pressed={l === locale} lang={l}
            className={cn("rounded-md px-2 py-1 font-semibold", l === locale ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200")}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("common.language")}>
      {LOCALES.map((l) => (
        <button key={l} role="radio" aria-checked={l === locale} onClick={() => choose(l)} lang={l}
          className={cn("rounded-xl border p-3 text-sm font-medium", l === locale ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-200" : "border-slate-200 dark:border-slate-700")}>
          {LOCALE_LABEL[l]}
        </button>
      ))}
    </div>
  );
}
