"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, DatabaseBackup, Sparkles, Lock, LogOut, Users, Moon, Smartphone, Sun, SunMoon, Tags } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { InstallButton } from "@/components/pwa";
import { Button, Card, CardTitle, Input } from "@/components/ui";
import { LOCK_CHANGED, LOCK_NOW } from "@/components/app-lock";
import { getAutoLock, hasPin, removePin, setAutoLock, setPin, validPin, verifyPin } from "@/lib/app-lock";
import { clearAllWorkspaceData } from "@/lib/workspace-clear";
import { api } from "@/lib/api";
import { PushSettings } from "@/components/push-settings";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark" | "system";

export function applyTheme(t: Theme) {
  try { localStorage.setItem("sft-theme", t); } catch { /* mode privat */ }
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function SettingsView({ lockId }: { lockId: string }) {
  const t = useT();
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    try { setTheme((localStorage.getItem("sft-theme") as Theme) || "system"); } catch { /* abaikan */ }
  }, []);

  async function logout() {
    const me = await api<{ id: string }>("/api/auth/me").catch(() => null);
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) await api("/api/push", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
    } catch { /* abaikan */ }
    if (me) await clearAllWorkspaceData(me.id);
    await api("/api/auth/logout", { method: "POST", body: {} }).catch(() => {});
    toast.success(t("auth.logout.done"));
    router.replace("/login");
    router.refresh();
  }

  const themes: { key: Theme; label: string; icon: typeof Sun }[] = [
    { key: "light", label: t("settings.theme.light"), icon: Sun }, { key: "dark", label: t("settings.theme.dark"), icon: Moon }, { key: "system", label: t("settings.theme.system"), icon: SunMoon },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">{t("settings.title")}</h1>

      <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <CardTitle>{t("settings.appearance")}</CardTitle>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("settings.theme")}>
          {themes.map((t) => (
            <button
              key={t.key}
              role="radio"
              aria-checked={theme === t.key}
              onClick={() => { setTheme(t.key); applyTheme(t.key); }}
              className={cn("flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium",
                theme === t.key ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-200" : "border-slate-200 dark:border-slate-700")}
            >
              <t.icon className="h-5 w-5" /> {t.label}
            </button>
          ))}
        </div>
      </section>

      <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <CardTitle>{t("settings.language")}</CardTitle>
        <LanguageSwitcher />
        <p className="mt-2 text-xs text-slate-500">{t("settings.language.hint")}</p>
      </section>

      <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <Link href="/pengaturan/kategori" className="flex items-center gap-3 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Tags className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("settings.categories")}</span><span className="block text-xs text-slate-500">{t("settings.categories.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/ruang" className="flex items-center gap-3 border-t border-slate-100 py-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Users className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("ws.manage")}</span><span className="block text-xs text-slate-500">{t("ws.settings.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/gabung" className="flex items-center gap-3 border-t border-slate-100 py-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Users className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("settings.hh")}</span><span className="block text-xs text-slate-500">{t("settings.hh.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/ai" data-testid="settings-ai-link" className="flex items-center gap-3 border-t border-slate-100 py-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Sparkles className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("aiset.title")}</span><span className="block text-xs text-slate-500">{t("aiset.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/perangkat" data-testid="settings-devices-link" className="flex items-center gap-3 border-t border-slate-100 py-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Smartphone className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("dev.title")}</span><span className="block text-xs text-slate-500">{t("dev.menuDesc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/cadangan" className="flex items-center gap-3 border-t border-slate-100 py-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><DatabaseBackup className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("settings.backup")}</span><span className="block text-xs text-slate-500">{t("settings.backup.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
      </section>

      <AppLockSettings userId={lockId} />
      <NotificationPrefs />
      <PushSettings />

      <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <CardTitle>{t("settings.app")}</CardTitle>
        <p className="mb-3 flex items-start gap-2 text-sm text-slate-500"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> {t("settings.app.desc")}</p>
        <InstallButton />
      </section>

      <button onClick={logout} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-red-600 dark:border-slate-700 dark:text-red-400">
        <LogOut className="h-4 w-4" /> {t("auth.logout")}
      </button>
    </div>
  );
}

const PREF_ITEMS: { key: string; label: MsgKey; hint: MsgKey }[] = [
  { key: "bills", label: "settings.notif.bills", hint: "settings.notif.bills.hint" },
  { key: "debts", label: "settings.notif.debts", hint: "settings.notif.debts.hint" },
  { key: "budgets", label: "settings.notif.budgets", hint: "settings.notif.budgets.hint" },
  { key: "savings", label: "settings.notif.savings", hint: "settings.notif.savings.hint" },
  { key: "daily_log", label: "settings.notif.daily", hint: "settings.notif.daily.hint" },
  { key: "daily_summary", label: "settings.notif.summary", hint: "settings.notif.summary.hint" },
];

function NotificationPrefs() {
  const t = useT();
  const [prefs, setPrefs] = useState<Record<string, boolean | number> | null>(null);
  useEffect(() => { api<{ notification_prefs: Record<string, boolean | number> }>("/api/preferences").then((r) => setPrefs(r.notification_prefs)).catch(() => {}); }, []);

  async function toggle(key: string) {
    if (!prefs) return;
    const next = !prefs[key];
    setPrefs({ ...prefs, [key]: next });
    try { await api("/api/preferences", { method: "PATCH", body: { [key]: next } }); }
    catch { setPrefs(prefs); toast.error(t("settings.notif.saveFail")); }
  }

  return (
    <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
      <CardTitle>{t("settings.notif")}</CardTitle>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {PREF_ITEMS.map((i) => (
          <li key={i.key} className="flex items-center gap-3 py-2.5">
            <label htmlFor={`pref-${i.key}`} className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{t(i.label)}</span>
              <span className="block text-xs text-slate-500">{t(i.hint)}</span>
            </label>
            <input id={`pref-${i.key}`} type="checkbox" role="switch" disabled={!prefs} checked={!!prefs?.[i.key]} onChange={() => toggle(i.key)} className="h-5 w-5 accent-emerald-600" />
          </li>
        ))}
      </ul>
    </section>
  );
}

const AUTO_LOCK_OPTIONS = [0, 1, 5, 15] as const;

function AppLockSettings({ userId }: { userId: string }) {
  const t = useT();
  const [enabled, setEnabled] = useState(false);
  const [auto, setAuto] = useState(1);
  const [mode, setMode] = useState<null | "set" | "change" | "off">(null);
  const [cur, setCur] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => { setEnabled(hasPin(userId)); setAuto(getAutoLock(userId)); }, [userId]);
  useEffect(() => { refresh(); }, [refresh]);
  const close = () => { setMode(null); setCur(""); setA(""); setB(""); };
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

  async function save() {
    if (!userId) return;
    setBusy(true);
    try {
      if (mode === "off") {
        if (!(await verifyPin(userId, cur))) { toast.error(t("lock.wrong")); return; }
        removePin(userId); toast.success(t("lock.disabled"));
      } else {
        if (mode === "change" && !(await verifyPin(userId, cur))) { toast.error(t("lock.wrong")); return; }
        if (!validPin(a)) { toast.error(t("lock.invalid")); return; }
        if (a !== b) { toast.error(t("lock.mismatch")); return; }
        await setPin(userId, a, mode === "set" ? 1 : getAutoLock(userId));
        toast.success(t("lock.saved"));
      }
      window.dispatchEvent(new Event(LOCK_CHANGED));
      refresh(); close();
    } finally { setBusy(false); }
  }

  return (
    <section data-testid="lock-settings" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
      <CardTitle>{t("lock.settings")}</CardTitle>
      <p className="mb-3 flex items-start gap-2 text-sm text-slate-500"><Lock className="mt-0.5 h-4 w-4 shrink-0" /> {t("lock.settings.desc")}</p>
      {!mode && !enabled && <Button onClick={() => setMode("set")} data-testid="lock-enable">{t("lock.enable")}</Button>}
      {!mode && enabled && (
        <div className="space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>{t("lock.auto")}</span>
            <select value={auto} onChange={(e) => { const v = Number(e.target.value); setAuto(v); setAutoLock(userId, v); }} aria-label={t("lock.auto")} className="h-10 rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
              {AUTO_LOCK_OPTIONS.map((m) => <option key={m} value={m}>{m === 0 ? t("lock.auto.now") : t("lock.auto.min", { n: m })}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => window.dispatchEvent(new Event(LOCK_NOW))} data-testid="lock-now">{t("lock.now")}</Button>
            <Button variant="secondary" onClick={() => setMode("change")}>{t("lock.change")}</Button>
            <Button variant="secondary" onClick={() => setMode("off")} data-testid="lock-disable">{t("lock.disable")}</Button>
          </div>
        </div>
      )}
      {mode && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          {(mode === "change" || mode === "off") && <Input type="password" inputMode="numeric" autoComplete="off" value={cur} onChange={(e) => setCur(digits(e.target.value))} placeholder={t("lock.current")} aria-label={t("lock.current")} data-testid="lock-cur" />}
          {mode !== "off" && <>
            <Input type="password" inputMode="numeric" autoComplete="off" value={a} onChange={(e) => setA(digits(e.target.value))} placeholder={t("lock.new")} aria-label={t("lock.new")} data-testid="lock-new" />
            <Input type="password" inputMode="numeric" autoComplete="off" value={b} onChange={(e) => setB(digits(e.target.value))} placeholder={t("lock.confirm")} aria-label={t("lock.confirm")} data-testid="lock-confirm" />
          </>}
          <div className="flex gap-2">
            <Button type="submit" loading={busy} data-testid="lock-save">{t("lock.save")}</Button>
            <Button type="button" variant="secondary" onClick={close}>{t("lock.cancel")}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
