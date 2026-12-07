"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/provider";
import { emitDataChanged } from "@/lib/events";
import { enqueueTx, idbSupported, LAST_USER_KEY, listQueue, removeQueued, snapSet, type QueuedTx } from "@/lib/offline";
import { deviceTimeZone, getRange } from "@/lib/periods";
import { useDataChanged } from "@/lib/events";
import { api } from "@/lib/api";
import { shouldAttempt, shouldNotifyFailure } from "@/lib/sync-policy";

type Status = "synced" | "pending" | "syncing" | "offline" | "error";

interface SyncCtx {
  userId: string;
  online: boolean;
  pending: number;
  status: Status;
  /** Simpan ke antrean lokal (dipakai saat offline / gagal jaringan). */
  queue: (item: QueuedTx) => Promise<void>;
  /** manual=true: coba juga item yang berulang kali ditolak server. */
  syncNow: (manual?: boolean) => Promise<void>;
}

const Ctx = createContext<SyncCtx | null>(null);
export const useSync = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSync di luar SyncProvider");
  return c;
};

/** Kirim satu item antrean ke server (POST /api/entries). Idempoten lewat client_ref. */
export async function sendQueued(item: QueuedTx): Promise<void> {
  await api("/api/entries", {
    body: {
      client_ref: item.client_ref,
      kind: item.kind,
      amount: item.amount,
      account_id: item.account_id,
      to_account_id: item.to_account_id ?? null,
      category_id: item.category_id ?? null,
      fee: item.fee ?? 0,
      occurred_at: item.occurred_at,
      description: item.description,
      note: item.note,
      payment_method: item.payment_method,
      source: item.source,
      merchant: item.merchant ?? null,
      items: item.items ?? null,
      person_name: item.person_name ?? null,
      alloc_method: item.alloc_method ?? null,
      alloc_pocket_id: item.alloc_pocket_id ?? null,
      alloc_overdraw: item.alloc_overdraw ?? null,
      reserve: item.reserve?.length ? item.reserve : null,
      dest_pocket_id: item.dest_pocket_id ?? null,
      use_reservation_ids: item.use_reservation_ids?.length ? item.use_reservation_ids : null,
    },
  });
}

const isNetworkError = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? "";
  return /fetch|network|load failed/i.test(m);
};

export function SyncProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const t = useT();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const running = useRef(false);
  const lastSnap = useRef(0);

  /** Simpan cuplikan baca-saja (bulan berjalan) untuk layar offline. Paling sering sekali per 60 dtk. */
  const refreshSnapshot = useCallback(async (force = false) => {
    if (!idbSupported() || !navigator.onLine) return;
    if (!force && Date.now() - lastSnap.current < 60_000) return;
    lastSnap.current = Date.now();
    try { localStorage.setItem(LAST_USER_KEY, userId); } catch { /* mode privat */ }
    try {
      const r = getRange("month");
      const [d, nw] = await Promise.all([
        api("/api/dashboard", { query: { start: r.start.toISOString(), end: r.end.toISOString(), tz: deviceTimeZone() } }),
        api("/api/net-worth").catch(() => null),
      ]);
      await snapSet(userId, "dashboard", d);
      if (nw) await snapSet(userId, "net-worth", nw);
    } catch { /* gagal diam-diam; cuplikan lama tetap ada */ }
  }, [userId]);

  const refreshCount = useCallback(async () => {
    if (!idbSupported()) return;
    try { setPending((await listQueue(userId)).length); } catch { /* abaikan */ }
  }, [userId]);

  const syncNow = useCallback(async (manual = false) => {
    if (running.current || !idbSupported() || !navigator.onLine) return;
    running.current = true;
    setSyncing(true);
    let sent = 0;
    let failed = 0;
    let notify = false;
    try {
      const items = (await listQueue(userId)).sort((a, b) => a.created_at.localeCompare(b.created_at));
      const due = items.filter((i) => shouldAttempt(i, manual));
      // item yang sudah menyerah (percobaan otomatis habis) tetap dihitung sebagai galat agar terlihat
      failed += items.length - due.length;
      notify = shouldNotifyFailure(due.map((i) => i.attempts), manual);
      for (const item of due) {
        try {
          await sendQueued(item);
          await removeQueued(userId, item.client_ref);
          sent++;
        } catch (e) {
          if (isNetworkError(e)) break; // koneksi putus lagi; coba nanti
          failed++;
          await enqueueTx(userId, { ...item, attempts: item.attempts + 1, last_error: (e as Error).message });
        }
      }
    } finally {
      running.current = false;
      setSyncing(false);
      setHasError(failed > 0);
      await refreshCount();
    }
    if (sent > 0) {
      toast.success(t("sync.done", { n: sent }));
      emitDataChanged();
    }
    if (failed > 0 && notify) toast.error(t("sync.failed", { n: failed }));
  }, [userId, refreshCount, t]);

  useEffect(() => {
    setOnline(navigator.onLine);
    refreshCount().then(() => syncNow());
    refreshSnapshot(true);
    const up = () => { setOnline(true); syncNow(); refreshSnapshot(true); };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const timer = setInterval(() => { syncNow(); refreshSnapshot(); }, 60_000); // jaga-jaga bila event online terlewat
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      clearInterval(timer);
    };
  }, [refreshCount, syncNow, refreshSnapshot]);
  useDataChanged(() => { refreshSnapshot(true); });

  const queue = useCallback(async (item: QueuedTx) => {
    await enqueueTx(userId, item);
    await refreshCount();
  }, [userId, refreshCount, t]);

  const status: Status = !online ? "offline" : syncing ? "syncing" : hasError ? "error" : pending > 0 ? "pending" : "synced";
  const value = useMemo(() => ({ userId, online, pending, status, queue, syncNow }), [userId, online, pending, status, queue, syncNow]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
