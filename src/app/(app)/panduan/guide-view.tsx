"use client";
import Link from "next/link";
import { ChevronDown, PlayCircle } from "lucide-react";
import { useQuickAdd } from "@/components/quick-add";
import { Button, Card, CardTitle } from "@/components/ui";
import { GUIDE_STEPS, stepKey } from "@/lib/guide";
import { useOnboarding } from "@/lib/onboarding";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";

export function GuideView() {
  const t = useT();
  const quickAdd = useQuickAdd();
  const { patch } = useOnboarding();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">{t("guide.title")}</h1>
          <p className="text-sm text-slate-500">{t("guide.sub")}</p>
        </div>
        <Button variant="secondary" onClick={() => void patch({ tour: "new" })} data-testid="replay-tour"><PlayCircle className="h-4 w-4" /> {t("guide.replay")}</Button>
      </header>

      <section aria-label={t("guide.topics")} className="space-y-2.5">
        {GUIDE_STEPS.map((s) => (
          <details key={s.id} className="group rounded-2xl border border-slate-200/70 bg-white shadow-card open:ring-1 open:ring-brand-200 dark:border-slate-800 dark:bg-slate-900 dark:open:ring-brand-900">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"><s.icon className="h-5 w-5" /></span>
              <span className="flex-1 text-sm font-semibold">{t(stepKey(s.id, "title"))}</span>
              <ChevronDown className="h-5 w-5 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-slate-100 px-4 py-3 text-sm dark:border-slate-800">
              <p className="text-slate-600 dark:text-slate-300">{t(stepKey(s.id, "desc"))}</p>
              <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
                {(["t1", "t2", "t3"] as const).map((k) => <li key={k}>{t(stepKey(s.id, k))}</li>)}
              </ul>
              {s.href === "add" && <Button variant="secondary" onClick={() => quickAdd()}>{t("guide.try")}</Button>}
              {s.href && s.href !== "add" && <Link href={s.href} className="inline-flex h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">{t("guide.try")}</Link>}
            </div>
          </details>
        ))}
      </section>

      <Card>
        <CardTitle>{t("guide.faq")}</CardTitle>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {[1, 2, 3, 4, 5].map((n) => (
            <details key={n} className="group py-2.5">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                {t(`guide.q${n}` as MsgKey)}<ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <p className="pb-1 pt-1 text-sm text-slate-600 dark:text-slate-300">{t(`guide.a${n}` as MsgKey)}</p>
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}
