"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Card, CardTitle } from "@/components/ui";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { friendlyError } from "@/lib/utils";

interface Item { id: string; actor_name: string | null; action: "insert" | "update" | "delete"; entity: "transaction" | "account"; summary: { kind?: string; amount?: number; description?: string; name?: string }; created_at: string }

/** Log aktivitas ruang bersama: siapa menambah/mengubah/menghapus transaksi dan rekening. Hanya dibaca. */
export function ActivityLog() {
  const t = useT();
  const [items, setItems] = useState<Item[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const load = useCallback(async (before?: string) => {
    try {
      const r = await api<{ items: Item[]; next: string | null }>(`/api/workspace-activity?limit=20${before ? `&before=${before}` : ""}`);
      setItems((cur) => (before && cur ? [...cur, ...r.items] : r.items)); setNext(r.next);
    } catch (e) { toast.error(friendlyError(e)); setItems((c) => c ?? []); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const what = (i: Item) => i.entity === "transaction"
    ? `${i.summary.description || t(`act.kind.${i.summary.kind === "income" ? "income" : i.summary.kind === "expense" ? "expense" : "other"}` as MsgKey)} · ${formatRupiah(Number(i.summary.amount ?? 0))}`
    : i.summary.name ?? "";

  return (
    <Card data-testid="activity-log">
      <CardTitle>{t("act.title")}</CardTitle>
      <p className="mt-1 text-xs text-slate-500">{t("act.note")}</p>
      {items === null ? null : items.length === 0 ? <p className="mt-3 text-sm text-slate-500" data-testid="activity-empty">{t("act.empty")}</p> : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((i) => (
            <li key={i.id} data-testid="activity-item" className="py-2 text-sm">
              <p><span className="font-medium">{i.actor_name ?? t("act.unknown")}</span> {t(`act.${i.action}.${i.entity}` as MsgKey)}: {what(i)}</p>
              <p className="text-xs text-slate-500">{formatDateTime(i.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
      {next && <Button className="mt-3" variant="secondary" onClick={() => load(next)}>{t("act.more")}</Button>}
    </Card>
  );
}
