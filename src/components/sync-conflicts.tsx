"use client";
import { useState } from "react";
import { Button, Modal } from "@/components/ui";
import { useSync } from "@/components/sync-provider";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { useT } from "@/i18n/provider";

/** Daftar perubahan offline yang bentrok; pengguna memilih versi sendiri atau versi server. */
export function SyncConflicts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const { conflicts, resolveConflict } = useSync();
  const [busy, setBusy] = useState<string | null>(null);
  async function pick(ref: string, choice: "mine" | "server") {
    setBusy(ref);
    try { await resolveConflict(ref, choice); } finally { setBusy(null); }
  }
  return (
    <Modal open={open} onClose={onClose} title={t("qe.title")}>
      <div className="space-y-4" data-testid="conflicts">
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("qe.intro")}</p>
        {conflicts.length === 0 && <p className="text-sm text-slate-500">—</p>}
        {conflicts.map((c) => (
          <div key={c.client_ref} data-testid="conflict-item" className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-sm font-semibold">{c.label}</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                <p className="mb-1 font-semibold">{t("qe.yours")} ({c.op === "delete" ? t("qe.delete") : t("qe.update")})</p>
                {c.op === "update" && c.patch ? (<><p className="tabular">{formatRupiah(c.patch.amount)}</p><p>{formatDateTime(c.patch.occurred_at)}</p><p>{c.patch.description ?? "—"}</p></>) : <p>—</p>}
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                <p className="mb-1 font-semibold">{t("qe.serverNow")}</p>
                {c.server ? (<><p className="tabular">{formatRupiah(c.server.amount)}</p><p>{formatDateTime(c.server.occurred_at)}</p><p>{c.server.description ?? "—"}</p></>) : <p>{t("qe.deleted")}</p>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" loading={busy === c.client_ref} disabled={!c.server && c.op === "update"} data-testid="conflict-mine" onClick={() => pick(c.client_ref, "mine")}>{c.op === "delete" ? t("qe.deleteMine") : t("qe.mine")}</Button>
              <Button variant="secondary" loading={busy === c.client_ref} data-testid="conflict-server" onClick={() => pick(c.client_ref, "server")}>{t("qe.server")}</Button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
