"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, DatabaseBackup, LogOut, Users, Moon, Smartphone, Sun, SunMoon, Tags } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { InstallButton } from "@/components/pwa";
import { Card, CardTitle } from "@/components/ui";
import { clearLocalData } from "@/lib/offline";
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

export function SettingsView() {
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
    if (me) await clearLocalData(me.id);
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

      <Card>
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
      </Card>

      <Card>
        <CardTitle>{t("settings.language")}</CardTitle>
        <LanguageSwitcher />
        <p className="mt-2 text-xs text-slate-500">{t("settings.language.hint")}</p>
      </Card>

      <Card className="p-0 sm:p-0">
        <Link href="/pengaturan/kategori" className="flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Tags className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("settings.categories")}</span><span className="block text-xs text-slate-500">{t("settings.categories.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/gabung" className="flex items-center gap-3 border-t border-slate-100 p-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><Users className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("settings.hh")}</span><span className="block text-xs text-slate-500">{t("settings.hh.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
        <Link href="/pengaturan/cadangan" className="flex items-center gap-3 border-t border-slate-100 p-4 dark:border-slate-800">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><DatabaseBackup className="h-5 w-5" /></span>
          <span className="flex-1"><span className="block text-sm font-semibold">{t("settings.backup")}</span><span className="block text-xs text-slate-500">{t("settings.backup.desc")}</span></span>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </Link>
      </Card>

      <NotificationPrefs />
      <PushSettings />

      <Card>
        <CardTitle>{t("settings.app")}</CardTitle>
        <p className="mb-3 flex items-start gap-2 text-sm text-slate-500"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> {t("settings.app.desc")}</p>
        <InstallButton />
      </Card>

      <button onClick={logout} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-red-600 dark:border-slate-700">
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
    <Card>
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
    </Card>
  );
}
