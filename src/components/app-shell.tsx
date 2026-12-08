"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Eye, EyeOff, LogOut, Menu, Plus } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui";
import { PwaBoot } from "@/components/pwa";
import { NotificationBell } from "@/components/notification-bell";
import { SyncBadge } from "@/components/sync-badge";
import { SyncProvider } from "@/components/sync-provider";
import { SmartInput, type InputMode } from "@/components/smart-input";
import type { TxTab } from "@/components/transaction-modal";
import { clearAllWorkspaceData } from "@/lib/workspace-clear";
import { MOBILE_PRIMARY, MORE_GROUPS, NAV_ITEMS as ALL_NAV_ITEMS } from "@/lib/nav";
import { isHrefVisible, visibleModules, type ModuleOverrides, type TrackingMode } from "@/lib/tracking";
import { api } from "@/lib/api";
import { QuickAddContext } from "@/components/quick-add";
import { Tour } from "@/components/tour";
import { LanguageSwitcher } from "@/components/language-switcher";
import { AppLock } from "@/components/app-lock";
import { WorkspaceSwitcher, type WorkspaceInfoClient } from "@/components/workspace-switcher";
import { useT } from "@/i18n/provider";
import { useHousehold } from "@/lib/household";
import { areaOfPage } from "@/lib/permissions";
import { setAmountsHidden } from "@/lib/format";
import { cn } from "@/lib/utils";

export { useQuickAdd } from "@/components/quick-add";

export function AppShell({ userId, accountId, userName, email, aiEnabled, workspace, tracking, children }: { tracking?: { tracking_mode: TrackingMode; enabled_modules: ModuleOverrides } | null; userId: string; accountId: string; userName: string; email: string; aiEnabled: boolean; workspace: WorkspaceInfoClient; children: ReactNode }) {
  const t = useT();
  // mode pelacakan hanya menyaring menu; halaman tetap bisa dibuka lewat alamat dan data tidak berubah
  const mods = useMemo(() => visibleModules(tracking?.tracking_mode ?? "advanced", tracking?.enabled_modules ?? {}), [tracking]);
  const { data: household } = useHousehold();
  const pathname = usePathname();
  const NAV_ITEMS = useMemo(() => ALL_NAV_ITEMS.filter((i) => isHrefVisible(i.href, mods) || pathname === i.href || pathname.startsWith(i.href + "/")), [mods, pathname]);
  const router = useRouter();
  const [addMode, setAddMode] = useState<InputMode>(null);
  const [addTab, setAddTab] = useState<TxTab>("expense");
  const [moreOpen, setMoreOpen] = useState(false);

  // sembunyikan nominal: disimpan per perangkat; `key` pada konten memaksa seluruh angka dirender ulang
  const [hideAmounts, setHideAmounts] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem("sft-hide-amounts") === "1") { setAmountsHidden(true); setHideAmounts(true); } } catch { /* mode privat */ }
  }, []);
  const toggleHide = useCallback(() => {
    setHideAmounts((cur) => {
      const next = !cur;
      setAmountsHidden(next);
      try { localStorage.setItem("sft-hide-amounts", next ? "1" : "0"); } catch { /* abaikan */ }
      return next;
    });
  }, []);

  /** Tanpa argumen: tampilkan pilihan Ketik / Foto / Suara. Dengan tab: langsung ke form manual. */
  const member = workspace.role === "member" ? { permissions: workspace.permissions, partnerName: workspace.ownerName } : null;
  const canAdd = !(member && member.permissions.transactions === "view");
  const pageArea = areaOfPage(pathname);
  const viewOnlyHere = !!(member && pageArea && member.permissions[pageArea] === "view");
  const openAdd = useCallback((tab?: TxTab) => {
    if (!canAdd) { toast.error(t("perm.noAdd")); return; }
    if (tab) { setAddTab(tab); setAddMode("manual"); }
    else { setAddTab("expense"); setAddMode("chooser"); }
  }, [canAdd, t]);

  // pintasan PWA (/dashboard?add=1 | voice | scan)
  useEffect(() => {
    const add = new URLSearchParams(window.location.search).get("add");
    if (add) {
      setAddMode(add === "voice" ? "voice" : add === "scan" ? "scan" : "chooser");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  async function logout() {
    await clearAllWorkspaceData(userId); // hapus data lokal semua ruang akun ini dari perangkat
    await api("/api/auth/logout", { method: "POST", body: {} }).catch(() => {});
    toast.success(t("auth.logout.done"));
    router.replace("/login");
    router.refresh();
  }

  const initial = (userName || email).charAt(0).toUpperCase();

  return (
    <SyncProvider userId={userId}>
    <QuickAddContext.Provider value={openAdd}>
      <PwaBoot />
      <Tour onAdd={() => openAdd()} />
      <a href="#konten" className="sr-only z-[60] rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{t("a11y.skip")}</a>
      <div id="app-shell" className="min-h-dvh sm:pl-[4.5rem] lg:pl-64">
        {/* Sidebar desktop */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[4.5rem] flex-col border-r border-slate-200/70 bg-white sm:flex lg:w-64 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-center gap-2.5 px-3 py-5 lg:justify-start lg:px-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
              <svg viewBox="0 0 64 64" className="h-6 w-6" aria-hidden>
                <path d="M42 18H25a6 6 0 0 0-6 6v2a6 6 0 0 0 6 6h14a6 6 0 0 1 6 6v2a6 6 0 0 1-6 6H20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="47" cy="18" r="4.5" fill="#fff" />
              </svg>
            </div>
            <span className="hidden font-bold lg:inline">Smart Finance</span>
          </div>
          {canAdd && <div className="px-3 pb-3 lg:px-4">
            <button
              onClick={() => openAdd()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-semibold text-white shadow-sm shadow-brand-700/30 hover:bg-brand-800"
            >
              <Plus className="h-5 w-5" /> <span className="hidden lg:inline">{t("shell.addTx")}</span>
            </button>
          </div>}
          <nav aria-label={t("a11y.navMain")} className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                title={t(item.label)}
                aria-label={t(item.label)}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "flex items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition lg:justify-start",
                  isActive(item.href)
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800",
                )}
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="hidden lg:inline">{t(item.label)}</span>
              </Link>
            ))}
          </nav>
          <div className="flex flex-col items-center gap-3 border-t border-slate-200/70 p-3 lg:flex-row lg:p-4 dark:border-slate-800">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700 dark:bg-brand-900 dark:text-brand-200">{initial}</div>
            <div className="hidden min-w-0 flex-1 lg:block">
              <p className="truncate text-sm font-semibold">{userName}</p>
              <p className="truncate text-xs text-slate-500">{email}</p>
            </div>
            <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" aria-label={t("auth.logout")} title={t("auth.logout")}>
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        <div className="sticky top-0 z-20 flex items-center justify-end bg-slate-50/90 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 backdrop-blur sm:px-6 dark:bg-slate-950/90">
          <button
            type="button" onClick={toggleHide} data-testid="hide-amounts" aria-pressed={hideAmounts}
            aria-label={t(hideAmounts ? "privacy.show" : "privacy.hide")} title={t(hideAmounts ? "privacy.show" : "privacy.hide")}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {hideAmounts ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
          <WorkspaceSwitcher active={workspace} />
          <LanguageSwitcher compact />
          <NotificationBell />
          <SyncBadge />
        </div>
        <main id="konten" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-3 outline-none sm:px-6 sm:pb-10">
          {household?.state === "none" && household.incoming && (
            <Link href="/pengaturan/gabung" data-testid="hh-banner" className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              <span>{t("hh.banner", { name: household.incoming.fromName })}</span><span className="shrink-0 font-semibold underline">{t("hh.bannerLink")}</span>
            </Link>
          )}
          {viewOnlyHere && member && (
            <p role="status" data-testid="view-only" className="mb-3 flex items-center gap-2 rounded-2xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              <Eye className="h-4 w-4 shrink-0" /> {t("perm.banner", { name: member.partnerName })}
            </p>
          )}
          <div key={hideAmounts ? "h" : "v"}>{children}</div>
        </main>

        {/* Bottom navigation HP */}
        <nav aria-label={t("a11y.navBottom")} className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto grid max-w-md grid-cols-5 items-end">
            {NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.href)).slice(0, 2).map((item) => (
              <BottomLink key={item.href} item={item} active={isActive(item.href)} />
            ))}
            <div className="flex justify-center">
              {canAdd && <button
                onClick={() => openAdd()}
                className="-mt-6 mb-1 flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-sm ring-4 ring-slate-50 active:scale-95 dark:ring-slate-950"
                aria-label={t("shell.addTx.aria")}
              >
                <Plus className="h-7 w-7" />
              </button>}
            </div>
            {NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.href)).slice(2).map((item) => (
              <BottomLink key={item.href} item={item} active={isActive(item.href)} />
            ))}
            <button
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium",
                NAV_ITEMS.some((i) => !MOBILE_PRIMARY.includes(i.href) && isActive(i.href)) ? "text-brand-700 dark:text-brand-400" : "text-slate-500",
              )}
            >
              <Menu className="h-5 w-5" aria-hidden />
              {t("nav.more")}
            </button>
          </div>
        </nav>

        <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={t("nav.menu")}>
          <div className="space-y-4" data-testid="more-menu">
            {MORE_GROUPS.filter((g) => g.hrefs.some((h) => NAV_ITEMS.some((i) => i.href === h))).map((g) => (
              <section key={g.title} aria-label={t(g.title)}>
                <h3 className="px-1 pb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{t(g.title)}</h3>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
                  {g.hrefs.map((href) => NAV_ITEMS.find((i) => i.href === href)).filter((i): i is NonNullable<typeof i> => !!i).map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        aria-current={isActive(item.href) ? "page" : undefined}
                        className={cn("flex min-h-11 items-center gap-3 px-3 text-sm", isActive(item.href) ? "font-semibold text-brand-700 dark:text-brand-400" : "text-slate-700 dark:text-slate-200")}
                      >
                        <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                        {t(item.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <button onClick={logout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm font-medium text-red-600 dark:border-slate-700">
            <LogOut className="h-4 w-4" /> {t("auth.logout")}
          </button>
        </Modal>

        <SmartInput mode={addMode} manualTab={addTab} aiEnabled={aiEnabled} onMode={setAddMode} />
      </div>
      <AppLock userId={accountId} onForgot={logout} />
    </QuickAddContext.Provider>
    </SyncProvider>
  );
}

function BottomLink({ item, active }: { item: (typeof ALL_NAV_ITEMS)[number]; active: boolean }) {
  const t = useT();
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn("flex min-h-12 flex-col items-center justify-center gap-0.5 py-2 text-[11px]", active ? "font-semibold text-brand-700 dark:text-brand-400" : "font-medium text-slate-500")}
    >
      <item.icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.75} aria-hidden />
      {t(item.short ?? item.label)}
    </Link>
  );
}
