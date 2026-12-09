"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Pencil, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { TxLeadIcon } from "@/components/tx-row";
import { Button, ConfirmDialog, Modal } from "@/components/ui";
import { emitDataChanged } from "@/lib/events";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { formatForeign } from "@/lib/currency";
import { useSync } from "@/components/sync-provider";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { methodLabel } from "@/components/pocket-ui";
import { KIND_LABEL, KIND_SIGN, PAYMENT_METHOD_LABEL, SOURCE_LABEL, type TxDetail } from "@/lib/types";
import { friendlyError } from "@/lib/utils";

export function TxDetailModal({ tx, onClose, onEdit }: { tx: TxDetail | null; onClose: () => void; onEdit: (tx: TxDetail) => void }) {
  const t = useT();
  const { queueEdit, online } = useSync();
  const [version, setVersion] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<{ id: string; name: string; url: string }[]>([]);
  const [rf, setRf] = useState<{ refunds: { id: string; transaction_id: string; amount: number; occurred_at: string; account_name: string }[]; refunded: number; remaining: number } | null>(null);
  const [rfAmount, setRfAmount] = useState("");
  const [rfOpen, setRfOpen] = useState(false);
  const loadRefunds = () => { if (tx?.kind === "expense") api<NonNullable<typeof rf>>(`/api/transactions/${tx.id}/refunds`).then(setRf).catch(() => setRf(null)); else setRf(null); };

  useEffect(() => { setRf(null); setRfOpen(false); loadRefunds(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tx?.id]);
  useEffect(() => {
    setFiles([]);
    if (!tx || !tx.attachment_count) return;
    api<{ files: { id: string; file_name: string | null }[] }>(`/api/transactions/${tx.id}/attachments`)
      .then((r) => setFiles(r.files.map((f) => ({ id: f.id, name: f.file_name ?? t("txd.attach"), url: `/api/attachments/${f.id}` }))))
      .catch(() => {});
  }, [tx]);

  if (!tx) return null;
  const isRefund = !!tx.is_refund;
  const editable = (tx.kind === "income" || tx.kind === "expense") && !isRefund;
  const isDebt = !!tx.debt_id;
  const sign = KIND_SIGN[tx.kind] > 0 ? "+" : "−";

  async function remove() {
    if (!tx) return;
    setBusy(true);
    try {
      if (!online) throw new TypeError("Failed to fetch");
      await api(`/api/transactions/${tx.id}`, { method: "DELETE" });
    } catch (error) {
      if (/fetch|network|load failed/i.test((error as Error).message) && (tx.kind === "income" || tx.kind === "expense") && !tx.is_refund) {
        await queueEdit({ client_ref: crypto.randomUUID(), op: "delete", target_id: tx.id, base_version: version, label: tx.description || tx.category_name || "—", created_at: new Date().toISOString(), attempts: 0 });
        setBusy(false); setConfirm(false);
        toast.success(t("qe.queuedDelete"));
        onClose();
        return;
      }
      setBusy(false);
      return toast.error(friendlyError(error));
    }
    setBusy(false);
    toast.success(tx.transfer_id ? t("txd.deletedTransfer") : t("txd.deleted"));
    setConfirm(false);
    emitDataChanged();
    onClose();
  }

  async function addRefund() {
    if (!tx) return;
    const amount = Number(rfAmount.replace(/[^\d.]/g, ""));
    if (!(amount > 0)) return toast.error(t("rf.invalid"));
    setBusy(true);
    try {
      await api(`/api/transactions/${tx.id}/refunds`, { method: "POST", body: { amount, client_ref: crypto.randomUUID() } });
      toast.success(t("rf.saved"));
      setRfOpen(false); setRfAmount(""); loadRefunds(); emitDataChanged();
    } catch (error) { toast.error(friendlyError(error)); }
    setBusy(false);
  }

  const rows: [string, string | null][] = [
    [t("common.type"), isRefund ? t("rf.kind") : t(KIND_LABEL[tx.kind])],
    [t("common.account"), tx.account_name],
    [t("common.category"), tx.category_name],
    [t("txd.time"), formatDateTime(tx.occurred_at)],
    [t("txd.merchant"), tx.merchant],
    [t("txd.method"), tx.payment_method ? (PAYMENT_METHOD_LABEL[tx.payment_method] ? t(PAYMENT_METHOD_LABEL[tx.payment_method]) : tx.payment_method) : null],
    [t("txd.source"), t(SOURCE_LABEL[tx.source])],
    [t("common.note"), tx.note],
    [t("hh.byLabel"), tx.created_by_name ?? null],
  ];
  if (tx.kind === "expense" && tx.alloc_method) {
    rows.push([t("pk.tx.method"), t(methodLabel(tx.alloc_method))]);
    if (tx.alloc_pocket_name) rows.push([t("pk.tx.pocket"), tx.alloc_pocket_name]);
    if (Number(tx.alloc_amount) > 0) rows.push([t("pk.tx.amount"), formatRupiah(tx.alloc_amount ?? 0)]);
    if (tx.alloc_at) rows.push([t("pk.tx.at"), formatDateTime(tx.alloc_at)]);
    if (tx.alloc_overdraw) rows.push([t("pk.tx.overdraw"), "✓"]);
  }
  if (tx.kind === "expense" && Number(tx.reserved_amount) > 0) rows.push([t("pk.tx.reserved"), formatRupiah(tx.reserved_amount ?? 0)]);

  return (
    <>
      <Modal open onClose={onClose} title={t("txd.title")}>
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <TxLeadIcon tx={tx} />
            <p className="text-sm text-slate-500">{tx.description || tx.category_name || t(KIND_LABEL[tx.kind])}</p>
            <p className="tabular text-3xl font-bold">{sign}{tx.fx_currency && tx.fx_amount != null ? formatForeign(tx.fx_amount, tx.fx_currency) : formatRupiah(tx.amount)}</p>
            {tx.fx_currency && tx.fx_amount != null && (
              <p className="tabular text-sm text-slate-500">≈ {formatRupiah(tx.amount)} · {t("fx.rateAt", { amt: `1 ${tx.fx_currency}`, rate: formatRupiah(tx.fx_rate ?? 0) })}</p>
            )}
          </div>
          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {tx.items && tx.items.length > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-semibold">{t("txd.items")}</p>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
                {tx.items.map((it, i) => (
                  <li key={i} className="flex justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 truncate">{it.qty}× {it.name}</span>
                    <span className="tabular shrink-0">{formatRupiah(it.price * (it.qty || 1))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {files.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold">{t("txd.attach")}</p>
              {files.map((f) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-brand-700 hover:underline dark:text-brand-400">
                  <ExternalLink className="h-4 w-4" /> {f.name}
                </a>
              ))}
            </div>
          )}
          {tx.kind === "expense" && rf && (
            <div className="space-y-2" data-testid="refund-section">
              <p className="text-sm font-semibold">{t("rf.title")}</p>
              {rf.refunds.length > 0 && (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
                  {rf.refunds.map((r) => <li key={r.id} data-testid="refund-item" className="flex justify-between gap-3 px-3 py-2"><span>{formatDateTime(r.occurred_at)} · {r.account_name}</span><span className="tabular">+{formatRupiah(r.amount)}</span></li>)}
                </ul>
              )}
              {rf.remaining > 0 && !rfOpen && <Button variant="secondary" className="w-full" data-testid="refund-open" onClick={() => { setRfAmount(String(rf.remaining)); setRfOpen(true); }}><Undo2 className="h-4 w-4" /> {t("rf.add")}</Button>}
              {rfOpen && (
                <div className="space-y-2 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <label className="block text-sm" htmlFor="rf-amount">{t("rf.amount", { max: formatRupiah(rf.remaining) })}</label>
                  <input id="rf-amount" data-testid="refund-amount" inputMode="numeric" value={rfAmount} onChange={(e) => setRfAmount(e.target.value)} className="tabular w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
                  <p className="text-xs text-slate-500">{t("rf.note")}</p>
                  <Button className="w-full" loading={busy} onClick={addRefund} data-testid="refund-save">{t("rf.save")}</Button>
                </div>
              )}
            </div>
          )}
          {isRefund && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">{t("rf.isRefundNote")}</p>}
          {isDebt && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">{t("txd.debtNote")}</p>}
          {tx.transfer_id && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">{t("txd.transferNote")}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" disabled={!editable} onClick={() => onEdit(tx)}><Pencil className="h-4 w-4" /> {t("common.edit")}</Button>
            <Button variant="danger" disabled={isDebt} onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /> {t("common.delete")}</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={confirm} danger loading={busy} title={t("txd.deleteTitle")} confirmLabel={t("common.delete")}
        message={t("txd.deleteMsg")} onConfirm={remove} onCancel={() => setConfirm(false)} />
    </>
  );
}
