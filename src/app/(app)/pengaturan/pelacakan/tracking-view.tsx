"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { Button, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { NAV_ITEMS } from "@/lib/nav";
import { MODULE_HREFS, MODULE_KEYS, TRACKING_MODES, visibleModules, type ModuleKey, type TrackingMode, type WidgetPref } from "@/lib/tracking";
import { resetTracking, type TrackingState } from "@/lib/tracking-client";
import { cn, friendlyError } from "@/lib/utils";

export function TrackingView() {
  const t = useT();
  const router = useRouter();
  const [s, setS] = useState<TrackingState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<TrackingState>("/api/preferences/tracking").then(setS).catch((e) => toast.error(friendlyError(e))); }, []);

  const save = useCallback(async (patch: Record<string, unknown>) => {
    setBusy(true);
    try {
      const r = await api<TrackingState>("/api/preferences/tracking", { method: "PATCH", body: patch });
      setS(r); resetTracking(); emitDataChanged(); router.refresh();
      toast.success(t("tr.saved"));
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  }, [router, t]);

  if (!s) return <div className="mx-auto max-w-2xl"><Skeleton className="h-64" /></div>;
  const mods = visibleModules(s.tracking_mode, s.enabled_modules);
  const base = visibleModules(s.tracking_mode, {});
  const label = (k: ModuleKey): MsgKey => NAV_ITEMS.find((i) => i.href === MODULE_HREFS[k])!.label;

  function toggleModule(k: ModuleKey, on: boolean) {
    const next = { ...s!.enabled_modules };
    if (base.has(k) === on) delete next[k]; else next[k] = on; // hanya simpan yang berbeda dari bawaan mode
    save({ enabled_modules: next });
  }
  function move(i: number, d: -1 | 1) {
    const w = [...s!.widgets]; const j = i + d;
    if (j < 0 || j >= w.length) return;
    [w[i], w[j]] = [w[j], w[i]];
    save({ dashboard_widgets: w });
  }
  const setVisible = (i: number, visible: boolean) => save({ dashboard_widgets: s.widgets.map((w: WidgetPref, k: number) => (k === i ? { ...w, visible } : w)) });

  return (
    <div className="mx-auto max-w-2xl space-y-6" data-testid="tracking-settings">
      <div>
        <h1 className="text-xl font-bold">{t("tr.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("tr.note")}</p>
      </div>

      <section aria-labelledby="tr-mode">
        <h2 id="tr-mode" className="mb-2 text-sm font-semibold">{t("tr.mode")}</h2>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="tr-mode">
          {TRACKING_MODES.map((m: TrackingMode) => (
            <button key={m} role="radio" aria-checked={s.tracking_mode === m} disabled={busy} data-testid={`mode-${m}`}
              onClick={() => s.tracking_mode !== m && save({ tracking_mode: m })}
              className={cn("rounded-xl border p-3 text-left", s.tracking_mode === m ? "border-brand-500 bg-brand-50 dark:bg-brand-950/50" : "border-slate-200 dark:border-slate-700")}>
              <span className="block text-sm font-semibold">{t(`tr.mode.${m}` as MsgKey)}</span>
              <span className="mt-1 block text-xs text-slate-500">{t(`tr.mode.${m}.d` as MsgKey)}</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="tr-mods">
        <h2 id="tr-mods" className="text-sm font-semibold">{t("tr.modules")}</h2>
        <p className="mb-2 text-xs text-slate-500">{t("tr.modules.hint")}</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
          {MODULE_KEYS.map((k) => (
            <li key={k}>
              <label className="flex min-h-11 items-center gap-3 px-3 text-sm">
                <input type="checkbox" className="h-4 w-4" data-testid={`mod-${k}`} checked={mods.has(k)} disabled={busy} onChange={(e) => toggleModule(k, e.target.checked)} />
                {t(label(k))}
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="tr-widgets">
        <h2 id="tr-widgets" className="text-sm font-semibold">{t("tr.widgets")}</h2>
        <p className="mb-2 text-xs text-slate-500">{t("tr.widgets.hint")}</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 dark:divide-slate-800 dark:border-slate-800" data-testid="widget-list">
          {s.widgets.map((w, i) => (
            <li key={w.id} data-widget={w.id} className="flex min-h-11 items-center gap-2 px-3">
              <label className="flex flex-1 items-center gap-3 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={w.visible} disabled={busy} onChange={(e) => setVisible(i, e.target.checked)} />
                {t(`tr.w.${w.id}` as MsgKey)}
              </label>
              <button className="rounded p-2 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800" aria-label={`${t("tr.up")}: ${t(`tr.w.${w.id}` as MsgKey)}`} disabled={busy || i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
              <button className="rounded p-2 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800" aria-label={`${t("tr.down")}: ${t(`tr.w.${w.id}` as MsgKey)}`} disabled={busy || i === s.widgets.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" className="mt-3" disabled={busy} onClick={() => save({ dashboard_widgets: null, enabled_modules: {} })}>{t("tr.reset")}</Button>
      </section>
    </div>
  );
}
