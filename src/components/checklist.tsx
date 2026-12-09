"use client";
import Link from "next/link";
import { Check, Circle, X } from "lucide-react";
import { Card, CardTitle } from "@/components/ui";
import { useOnboarding } from "@/lib/onboarding";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";

const ITEMS = [
  { key: "accounts", label: "chk.accounts", href: "/rekening" },
  { key: "transactions", label: "chk.transactions", href: "add" },
  { key: "budgets", label: "chk.budgets", href: "/anggaran" },
  { key: "reminders", label: "chk.reminders", href: "/tagihan" },
] as const;

/** Daftar "langkah awal" di dashboard: progres nyata dari data pengguna, bisa disembunyikan. */
export function Checklist({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  const { state, patch } = useOnboarding();
  if (!state || state.hidden) return null;
  const done = ITEMS.filter((i) => state.steps[i.key]).length;
  const all = done === ITEMS.length;
  if (all && state.tour === "seen") {
    return (
      <Card data-testid="checklist-done" className="flex items-center gap-3">
        <span className="sft-pop flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950"><Check className="h-5 w-5" /></span>
        <p className="flex-1 text-sm font-medium">{t("chk.allDone")}</p>
        <button onClick={() => void patch({ hidden: true })} className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("chk.hide")}><X className="h-4 w-4" /></button>
      </Card>
    );
  }
  return (
    <Card data-testid="checklist">
      <CardTitle action={<button onClick={() => void patch({ hidden: true })} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("chk.hide")}><X className="h-4 w-4" /></button>}>
        {t("chk.title")} · <span className="font-normal text-slate-500">{t("chk.progress", { done, total: ITEMS.length })}</span>
      </CardTitle>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={ITEMS.length} aria-valuenow={done} aria-label={t("chk.title")}>
        <div className="h-full rounded-full bg-brand-600 transition-all duration-500" style={{ width: `${(done / ITEMS.length) * 100}%` }} />
      </div>
      <ul className="space-y-1">
        {ITEMS.filter((it) => !state.steps[it.key]).map((it) => { // langkah selesai tidak ditampilkan lagi: kartu mengecil seiring progres
          const ok = false;
          const inner = (
            <>
              {ok ? <Check className="h-5 w-5 rounded-full bg-emerald-100 p-0.5 text-emerald-700 dark:bg-emerald-950" /> : <Circle className="h-5 w-5 text-slate-300 dark:text-slate-600" />}
              <span className={cn("text-sm", ok && "text-slate-500 line-through")}>{t(it.label)}</span>
            </>
          );
          const cls = "flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60";
          return (
            <li key={it.key}>
              {it.href === "add" ? <button onClick={onAdd} className={cls}>{inner}</button> : <Link href={it.href} className={cls}>{inner}</Link>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
