"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { emitDataChanged } from "@/lib/events";
import { enqueueTx, idbSupported, listQueue, removeQueued, type QueuedTx } from "@/lib/offline";
import { getSupabase } from "@/lib/supabase/client";

type Status = "synced" | "pending" | "syncing" | "offline" | "error";

interface SyncCtx {
  userId: string;
  online: boolean;
  pending: number;
  status: Status;
  /** Simpan ke antrean lokal (dipakai saat offline / gagal jaringan). */
  queue: (item: QueuedTx) => Promise<void>;
  syncNow: () => Promise<void>;
}

const Ctx = createContext<SyncCtx | null>(null);
export const useSync = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSync di luar SyncProvider");
  return c;
};

/** Kirim satu item antrean ke server. Idempoten lewat client_ref. */
export async function sendQueued(item: QueuedTx): Promise<void> {
  const supabase = getSupabase();
  if (item.kind === "debt_payable" || item.kind === "debt_receivable") {
    const { error } = await supabase.rpc("create_debt", {
      p_direction: item.kind === "debt_payable" ? "payable" : "receivable",
      p_person_name: item.person_name,
      p_amount: item.amount,
      p_account_id: item.account_id,
      p_occurred_at: item.occurred_at,
      p_due_date: null,
      p_description: item.description,
      p_client_ref: item.client_ref,
      p_source: item.source,
    });
    if (error) throw error;
    return;
  }
  if (item.kind === "debt_repay" || item.kind === "debt_collect") {
    // cari utang/piutang aktif tertua atas nama orang tersebut
    const direction = item.kind === "debt_repay" ? "payable" : "receivable";
    const { data, error: findErr } = await supabase.from("debt_balances").select("id, remaining_amount, person_name")
      .eq("direction", direction).neq("status", "paid").ilike("person_name", (item.person_name ?? "").replace(/[%_]/g, "")).order("occurred_at").limit(1);
    if (findErr) throw findErr;
    if (!data?.length) throw new Error(`Tidak ada ${direction === "payable" ? "utang" : "piutang"} aktif atas nama ${item.person_name}.`);
    const { error } = await supabase.rpc("pay_debt", {
      p_debt_id: data[0].id, p_amount: item.amount, p_account_id: item.account_id,
      p_paid_at: item.occurred_at, p_note: item.note, p_client_ref: item.client_ref,
    });
    if (error) throw error;
    return;
  }
  if (item.kind === "transfer") {
    const { error } = await supabase.rpc("create_transfer", {
      p_from_account: item.account_id,
      p_to_account: item.to_account_id,
      p_amount: item.amount,
      p_fee: item.fee ?? 0,
      p_occurred_at: item.occurred_at,
      p_description: item.description,
      p_note: item.note,
      p_client_ref: item.client_ref,
      p_source: item.source,
    });
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from("transactions").insert({
    account_id: item.account_id,
    category_id: item.category_id ?? null,
    kind: item.kind,
    amount: item.amount,
    occurred_at: item.occurred_at,
    description: item.description,
    note: item.note,
    payment_method: item.payment_method,
    merchant: item.merchant ?? null,
    items: item.items ?? null,
    source: item.source,
    client_ref: item.client_ref,
  });
  if (error && error.code !== "23505") throw error; // 23505 = sudah tersimpan sebelumnya
}

const isNetworkError = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? "";
  return /fetch|network|load failed/i.test(m);
};

export function SyncProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const running = useRef(false);

  const refreshCount = useCallback(async () => {
    if (!idbSupported()) return;
    try { setPending((await listQueue(userId)).length); } catch { /* abaikan */ }
  }, [userId]);

  const syncNow = useCallback(async () => {
    if (running.current || !idbSupported() || !navigator.onLine) return;
    running.current = true;
    setSyncing(true);
    let sent = 0;
    let failed = 0;
    try {
      const items = (await listQueue(userId)).sort((a, b) => a.created_at.localeCompare(b.created_at));
      for (const item of items) {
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
      toast.success(`${sent} transaksi offline berhasil disinkronkan.`);
      emitDataChanged();
    }
    if (failed > 0) toast.error(`${failed} transaksi gagal disinkronkan. Periksa data lalu coba lagi.`);
  }, [userId, refreshCount]);

  useEffect(() => {
    setOnline(navigator.onLine);
    refreshCount().then(() => syncNow());
    const up = () => { setOnline(true); syncNow(); };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const timer = setInterval(() => syncNow(), 60_000); // jaga-jaga bila event online terlewat
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      clearInterval(timer);
    };
  }, [refreshCount, syncNow]);

  const queue = useCallback(async (item: QueuedTx) => {
    await enqueueTx(userId, item);
    await refreshCount();
  }, [userId, refreshCount]);

  const status: Status = !online ? "offline" : syncing ? "syncing" : hasError ? "error" : pending > 0 ? "pending" : "synced";
  const value = useMemo(() => ({ userId, online, pending, status, queue, syncNow }), [userId, online, pending, status, queue, syncNow]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
