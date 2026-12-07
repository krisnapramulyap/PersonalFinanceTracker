"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BarChart3, Bell, CheckCheck, HandCoins, NotebookPen, PiggyBank, Receipt, Repeat, Target, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cn, friendlyError } from "@/lib/utils";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";

interface Reminder { id: string; type: string; title: string; message: string | null; due_date: string; is_read: boolean }

const META: Record<string, { icon: LucideIcon; href: string; label: MsgKey }> = {
  bill: { icon: Receipt, href: "/tagihan", label: "notif.type.bill" },
  subscription: { icon: Repeat, href: "/langganan", label: "notif.type.subscription" },
  debt: { icon: HandCoins, href: "/utang-piutang", label: "notif.type.debt" },
  budget: { icon: Target, href: "/anggaran", label: "notif.type.budget" },
  savings: { icon: PiggyBank, href: "/tabungan", label: "notif.type.savings" },
  daily_log: { icon: NotebookPen, href: "/transaksi", label: "notif.type.daily_log" },
  daily_summary: { icon: BarChart3, href: "/dashboard", label: "notif.type.daily_summary" },
};

const notify = () => window.dispatchEvent(new Event("sft:reminders-changed"));

export function NotificationsView() {
  const t = useT();
  const [items, setItems] = useState<Reminder[] | null>(null);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: Reminder[]; unread: number }>("/api/reminders");
      setItems(r.items); setUnread(r.unread);
    } catch (e) { toast.error(friendlyError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function mark(id: string | null, read: boolean) {
    try {
      const r = await api<{ unread: number }>("/api/reminders/read", { body: id ? { id, read } : { all: true, read } });
      setUnread(r.unread);
      setItems((cur) => cur?.map((x) => (id === null || x.id === id ? { ...x, is_read: read } : x)) ?? cur);
      notify();
    } catch (e) { toast.error(friendlyError(e)); }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("notif.title")}</h1>
        {unread > 0 && <Button variant="secondary" onClick={() => mark(null, true)}><CheckCheck className="h-4 w-4" /> {t("notif.markAll")}</Button>}
      </div>
      <p className="text-sm text-slate-500">{t("notif.intro")} <Link href="/pengaturan" className="font-medium text-brand-700 underline dark:text-brand-400">{t("nav.settings")}</Link>.</p>

      {items === null ? (
        <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Bell className="h-6 w-6" />} title={t("notif.empty")} description={t("notif.emptyDesc")} />
      ) : (
        <ul data-testid="notif-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
          {items.map((r) => {
            const m = META[r.type] ?? META.bill;
            return (
              <li key={r.id}>
                <div className={cn("flex items-start gap-3 py-3", !r.is_read && "-mx-3 rounded-lg bg-brand-50/60 px-3 dark:bg-brand-950/30")}>
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/60"><m.icon className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{r.title}</span>
                      {!r.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label={t("notif.unread")} />}
                    </p>
                    {r.message && <p className="text-sm text-slate-600 dark:text-slate-300">{r.message}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                      <span>{t(m.label)} · {formatDate(r.due_date)}</span>
                      <Link href={m.href} onClick={() => !r.is_read && mark(r.id, true)} className="font-medium text-brand-700 hover:underline dark:text-brand-400">{t("common.open")}</Link>
                      <button onClick={() => mark(r.id, !r.is_read)} className="hover:underline">{r.is_read ? t("notif.markUnread") : t("notif.markRead")}</button>
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
