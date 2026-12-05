"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { GUIDE_STEPS, stepKey } from "@/lib/guide";
import { useOnboarding } from "@/lib/onboarding";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";

/** Tur pengenalan langkah demi langkah. Muncul otomatis untuk akun baru, dan dapat diulang dari menu Panduan. */
export function Tour({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  const router = useRouter();
  const { state, patch } = useOnboarding();
  const [i, setI] = useState(0);
  const open = state?.tour === "new";
  useEffect(() => { if (open) setI(0); }, [open]);
  if (!open) return null;

  const total = GUIDE_STEPS.length;
  const step = GUIDE_STEPS[i];
  const last = i === total - 1;
  const finish = () => { void patch({ tour: "seen" }); };
  const tryIt = () => {
    finish();
    if (step.href === "add") setTimeout(onAdd, 150);
    else if (step.href) router.push(step.href);
  };

  return (
    <Modal open onClose={finish} title={t("guide.step", { n: i + 1, total })}>
      <div data-testid="tour" className="space-y-4">
        <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={i + 1} aria-label={t("guide.step", { n: i + 1, total })}>
          {GUIDE_STEPS.map((s, k) => <span key={s.id} className={cn("h-1.5 flex-1 rounded-full transition-colors", k <= i ? "bg-brand-600" : "bg-slate-200 dark:bg-slate-700")} />)}
        </div>
        <div key={step.id} className="sft-rise space-y-3 text-center">
          <div className="sft-pop mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"><step.icon className="h-8 w-8" /></div>
          <h3 className="text-lg font-bold">{t(stepKey(step.id, "title"))}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t(stepKey(step.id, "desc"))}</p>
          <ul className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-left text-sm dark:bg-slate-800/60">
            {(["t1", "t2", "t3"] as const).map((k) => (
              <li key={k} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>{t(stepKey(step.id, k))}</span></li>
            ))}
          </ul>
          {step.href && <Button variant="secondary" className="w-full" onClick={tryIt}>{t("guide.try")}</Button>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={finish}>{t("guide.skip")}</Button>
          <span className="flex-1" />
          {i > 0 && <Button variant="secondary" onClick={() => setI(i - 1)}><ArrowLeft className="h-4 w-4" /> {t("guide.back")}</Button>}
          {last ? <Button data-autofocus onClick={finish}>{t("guide.done")}</Button> : <Button data-autofocus onClick={() => setI(i + 1)}>{t("guide.next")} <ArrowRight className="h-4 w-4" /></Button>}
        </div>
      </div>
    </Modal>
  );
}
