"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/provider";
import { emitDataChanged } from "@/lib/events";
import { enqueueTx, idbSupported, LAST_USER_KEY, listQueue, removeQueued, snapSet, type QueuedTx } from "@/lib/offline";
import { classifyEditError, editDue, isEdit, mergeEdit, type QueuedEdit } from "@/lib/queue-ops";
import { loadPeriodCfg } from "@/lib/period-prefs";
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
  /** Simpan perubahan/hapus transaksi saat offline (dengan kontrol versi). */
  queueEdit: (edit: QueuedEdit) => Promise<void>;
  /** Perubahan offline yang bentrok dengan perubahan di perangkat lain; menunggu keputusan pengguna. */
  conflicts: QueuedEdit[];
  resolveConflict: (ref: string, choice: "mine" | "server") => Promise<void>;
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

/** Kirim satu perubahan antrean (PATCH/DELETE dengan if_version). */
async function sendEdit(e: QueuedEdit, version: string | null): Promise<void> {
  if (e.op === "delete") {
    await api(`/api/transactions/${e.target_id}`, { method: "DELETE", query: { if_version: version ?? undefined } });
  } else {
    await api(`/api/transactions/${e.target_id}`, { method: "PATCH", body: { ...e.patch, if_version: version } });
  }
}

const isNetworkError = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? "";
  return /fetch|network|load failed/i.test(m);
};

const MAX_AUTO = 3;

/** Nilai terkini di server (untuk dibandingkan saat konflik); null bila transaksi sudah tidak ada. */
async function fetchServer(id: string): Promise<QueuedEdit["server"]> {
  try { return (await api<{ server: QueuedEdit["server"] }>(`/api/transactions/${id}`)).server; } catch { return null; }
}

/** Minta Background Sync (Chromium) agar antrean dikosongkan saat koneksi kembali walau tab ditutup; browser lain memakai event online/timer. */
function requestBackgroundSync() {
  navigator.serviceWorker?.ready.then((r) => (r as unknown as { sync?: { register: (t: string) => Promise<void> } }).sync?.register("sft-flush")).catch(() => {});
}

export function SyncProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const t = useT();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [conflicts, setConflicts] = useState<QueuedEdit[]>([]);
  const running = useRef(false);
  const lastSnap = useRef(0);

  /** Simpan cuplikan baca-saja (bulan berjalan) untuk layar offline. Paling sering sekali per 60 dtk. */
  const refreshSnapshot = useCallback(async (force = false) => {
    if (!idbSupported() || !navigator.onLine) return;
    if (!force && Date.now() - lastSnap.current < 60_000) return;
    lastSnap.current = Date.now();
    try { localStorage.setItem(LAST_USER_KEY, userId); } catch { /* mode privat */ }
    try {
      const r = getRange("month", undefined, new Date(), await loadPeriodCfg());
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
    try {
      const all = await listQueue(userId);
      const c = all.filter((i): i is QueuedEdit => isEdit(i) && !!i.conflict);
      setConflicts(c);
      setPending(all.length - c.length);
    } catch { /* abaikan */ }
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
      const due = items.filter((i) => (isEdit(i) ? editDue(i, manual, MAX_AUTO) : shouldAttempt(i, manual)));
      // item yang sudah menyerah (percobaan otomatis habis) tetap dihitung sebagai galat agar terlihat
      failed += items.filter((i) => !isEdit(i) || !i.conflict).length - due.length;
      notify = shouldNotifyFailure(due.map((i) => i.attempts), manual);
      for (const item of due) {
        try {
          if (isEdit(item)) await sendEdit(item, item.base_version);
          else await sendQueued(item);
          await removeQueued(userId, item.client_ref);
          sent++;
        } catch (e) {
          if (isEdit(item)) {
            const out = classifyEditError(item.op, (e as { status?: number }).status, (e as Error).message ?? "");
            if (out === "network") break;
            if (out === "gone") { await removeQueued(userId, item.client_ref); sent++; continue; }
            if (out === "conflict-version" || out === "conflict-deleted") {
              const server = await fetchServer(item.target_id);
              await enqueueTx(userId, { ...item, conflict: out === "conflict-version" ? "version" : "deleted", server, last_error: (e as Error).message });
              failed++;
              continue;
            }
          }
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
    const onSw = (e: MessageEvent) => { if (e.data?.type === "FLUSH_QUEUE") syncNow(); };
    navigator.serviceWorker?.addEventListener("message", onSw);
    const timer = setInterval(() => { syncNow(); refreshSnapshot(); }, 60_000); // jaga-jaga bila event online terlewat
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      navigator.serviceWorker?.removeEventListener("message", onSw);
      clearInterval(timer);
    };
  }, [refreshCount, syncNow, refreshSnapshot]);
  useDataChanged(() => { refreshSnapshot(true); });

  const queue = useCallback(async (item: QueuedTx) => {
    await enqueueTx(userId, item);
    await refreshCount();
    requestBackgroundSync();
  }, [userId, refreshCount, t]);

  const queueEdit = useCallback(async (edit: QueuedEdit) => {
    const existing = (await listQueue(userId)).filter(isEdit);
    const merged = mergeEdit(existing, edit).find((e) => e.target_id === edit.target_id)!;
    for (const old of existing.filter((e) => e.target_id === edit.target_id && e.client_ref !== merged.client_ref)) await removeQueued(userId, old.client_ref);
    requestBackgroundSync();
    await enqueueTx(userId, merged);
    await refreshCount();
  }, [userId, refreshCount]);

  /** mine = pakai perubahan saya (kirim ulang dengan versi terbaru); server = buang perubahan saya. */
  const resolveConflict = useCallback(async (ref: string, choice: "mine" | "server") => {
    const item = (await listQueue(userId)).find((i) => i.client_ref === ref);
    if (!item || !isEdit(item)) return;
    if (choice === "server") {
      await removeQueued(userId, ref);
      await refreshCount();
      return;
    }
    try {
      const cur = await api<{ version: string }>(`/api/transactions/${item.target_id}`);
      await sendEdit(item, cur.version);
      await removeQueued(userId, ref);
      toast.success(t("qe.resolvedMine"));
      emitDataChanged();
    } catch (e) {
      if ((e as { status?: number }).status === 404) { await removeQueued(userId, ref); toast.error(t("qe.gone")); }
      else toast.error((e as Error).message);
    }
    await refreshCount();
  }, [userId, refreshCount, t]);

  const status: Status = !online ? "offline" : syncing ? "syncing" : hasError || conflicts.length > 0 ? "error" : pending > 0 ? "pending" : "synced";
  const value = useMemo(() => ({ userId, online, pending, status, queue, queueEdit, conflicts, resolveConflict, syncNow }), [userId, online, pending, status, queue, queueEdit, conflicts, resolveConflict, syncNow]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
