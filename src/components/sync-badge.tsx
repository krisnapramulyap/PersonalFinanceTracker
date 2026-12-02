"use client";
import { CloudOff, RefreshCw, TriangleAlert, Check } from "lucide-react";
import { useSync } from "@/components/sync-provider";
import { cn } from "@/lib/utils";

/** Status sinkronisasi: tersinkron / menunggu / sedang sinkron / offline / gagal. */
export function SyncBadge({ className }: { className?: string }) {
  const { status, pending, syncNow } = useSync();
  const cfg = {
    synced: { icon: Check, text: "Tersinkron", cls: "bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300" },
    pending: { icon: RefreshCw, text: `${pending} menunggu`, cls: "bg-warning-soft text-warning dark:bg-orange-950/40 dark:text-warning-dark" },
    syncing: { icon: RefreshCw, text: "Menyinkronkan…", cls: "bg-transfer-soft text-transfer dark:bg-blue-950/40 dark:text-transfer-dark" },
    offline: { icon: CloudOff, text: pending ? `Offline · ${pending} tersimpan` : "Offline", cls: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
    error: { icon: TriangleAlert, text: "Gagal sinkron", cls: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  }[status];
  const Icon = cfg.icon;
  const clickable = status === "pending" || status === "error";
  return (
    <button
      type="button"
      onClick={clickable ? syncNow : undefined}
      disabled={!clickable}
      aria-live="polite"
      className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium", cfg.cls, className)}
    >
      <Icon className={cn("h-3.5 w-3.5", status === "syncing" && "animate-spin")} />
      {cfg.text}
    </button>
  );
}
