"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, HandCoins, NotebookPen, PiggyBank, Receipt, Repeat, Target, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cn, friendlyError } from "@/lib/utils";

interface Reminder { id: string; type: string; title: string; message: string | null; due_date: string; is_read: boolean }

const META: Record<string, { icon: LucideIcon; href: string; label: string }> = {
  bill: { icon: Receipt, href: "/tagihan", label: "Tagihan" },
  subscription: { icon: Repeat, href: "/langganan", label: "Langganan" },
  debt: { icon: HandCoins, href: "/utang-piutang", label: "Utang/Piutang" },
  budget: { icon: Target, href: "/anggaran", label: "Anggaran" },
  savings: { icon: PiggyBank, href: "/tabungan", label: "Target Tabungan" },
  daily_log: { icon: NotebookPen, href: "/transaksi", label: "Catat harian" },
};

const notify = () => window.dispatchEvent(new Event("sft:reminders-changed"));

export function NotificationsView() {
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
        <h1 className="flex-1 text-xl font-bold">Notifikasi</h1>
        {unread > 0 && <Button variant="secondary" onClick={() => mark(null, true)}><CheckCheck className="h-4 w-4" /> Tandai semua dibaca</Button>}
      </div>
      <p className="text-sm text-slate-500">Pengingat tagihan, langganan, utang, anggaran, dan target tabungan. Atur jenis pengingat di <Link href="/pengaturan" className="font-medium text-brand-700 underline dark:text-brand-400">Pengaturan</Link>.</p>

      {items === null ? (
        <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
      ) : items.length === 0 ? (
        <Card><EmptyState icon={<Bell className="h-6 w-6" />} title="Belum ada notifikasi" description="Pengingat akan muncul otomatis saat ada tagihan, utang, atau anggaran yang perlu perhatian." /></Card>
      ) : (
        <ul className="space-y-2">
          {items.map((r) => {
            const m = META[r.type] ?? META.bill;
            return (
              <li key={r.id}>
                <Card className={cn("flex items-start gap-3 !p-3", !r.is_read && "border-brand-300 bg-brand-50/50 dark:border-brand-800 dark:bg-brand-950/30")}>
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/60"><m.icon className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{r.title}</span>
                      {!r.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label="Belum dibaca" />}
                    </p>
                    {r.message && <p className="text-sm text-slate-600 dark:text-slate-300">{r.message}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                      <span>{m.label} · {formatDate(r.due_date)}</span>
                      <Link href={m.href} onClick={() => !r.is_read && mark(r.id, true)} className="font-medium text-brand-700 hover:underline dark:text-brand-400">Buka</Link>
                      <button onClick={() => mark(r.id, !r.is_read)} className="hover:underline">{r.is_read ? "Tandai belum dibaca" : "Tandai dibaca"}</button>
                    </p>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
