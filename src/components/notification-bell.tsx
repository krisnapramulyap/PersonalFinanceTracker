"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { useT } from "@/i18n/provider";

/** Lonceng di header: jumlah pengingat belum dibaca. Memuat ulang saat data berubah dan tiap 5 menit. */
export function NotificationBell() {
  const t = useT();
  const [unread, setUnread] = useState(0);
  const load = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try { setUnread((await api<{ unread: number }>("/api/reminders", { query: { limit: 1 } })).unread); } catch { /* offline / sesi: abaikan */ }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60_000);
    window.addEventListener("sft:reminders-changed", load);
    return () => { clearInterval(t); window.removeEventListener("sft:reminders-changed", load); };
  }, [load]);
  useDataChanged(load);

  return (
    <Link href="/notifikasi" aria-label={unread ? t("notif.ariaUnread", { n: unread }) : t("notif.aria")} className="relative mr-2 flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
      <Bell className="h-[18px] w-[18px]" />
      {unread > 0 && <span className="absolute right-0.5 top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white">{unread > 99 ? "99+" : unread}</span>}
    </Link>
  );
}
