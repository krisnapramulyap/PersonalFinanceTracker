"use client";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { formatRate } from "@/lib/currency";

/** Saran kurs terbuka (Frankfurter). Hanya saran: tidak mengisi apa pun sebelum pengguna menekan "Pakai". */
export function FxSuggest({ currency, onUse }: { currency: string; onUse: (rate: string) => void }) {
  const t = useT();
  const [s, setS] = useState<{ rate: number | null; date: string | null } | "loading">("loading");
  useEffect(() => {
    let live = true;
    setS("loading");
    api<{ rate: number | null; date: string | null }>("/api/fx/rate", { query: { currency } })
      .then((r) => { if (live) setS(r); })
      .catch(() => { if (live) setS({ rate: null, date: null }); });
    return () => { live = false; };
  }, [currency]);
  if (s === "loading") return null;
  if (s.rate == null) return <p className="text-xs text-slate-500" data-testid="fx-suggest-none">{t("fx.suggestNone")}</p>;
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500" data-testid="fx-suggest">
      <span>{t("fx.suggest", { cur: currency, rate: formatRate(s.rate), date: s.date ?? "" })}</span>
      <button type="button" className="rounded-lg px-2 py-1 font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-200 dark:hover:bg-slate-800" data-testid="fx-suggest-use" onClick={() => onUse(formatRate(s.rate!))}>{t("fx.suggestUse")}</button>
    </p>
  );
}
