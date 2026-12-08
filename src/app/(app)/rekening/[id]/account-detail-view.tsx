"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowLeftRight, Pencil, Power, Scale, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { AccountForm, ACCOUNT_TYPE_LABEL } from "@/components/account-form";
import { CardDetails } from "@/components/card-details";
import { CardStatements } from "@/components/card-statements";
import { ACCOUNT_TYPE_ICON, IconBadge } from "@/components/category-icon";
import { AmountField, useRef2 } from "@/components/forms";
import { AllocationSummary, PocketsSection, ReservationsSection } from "@/components/pocket-ui";
import { TransactionModal } from "@/components/transaction-modal";
import { TransferModal } from "@/components/transfer-modal";
import { TxDetailModal } from "@/components/tx-detail-modal";
import { AMOUNT_COLOR, TxLeadIcon } from "@/components/tx-row";
import { Button, Card, ConfirmDialog, EmptyState, Modal, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { adjustmentPlan } from "@/lib/adjust";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { KIND_LABEL, KIND_SIGN, type AccountBalance, type TxDetail } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

interface Detail {
  account: AccountBalance;
  summary: { income: number; expense: number; transfer_in: number; transfer_out: number };
}
const PAGE = 30;

export function AccountDetailView({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const { accounts, pockets } = useRef2(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [rows, setRows] = useState<TxDetail[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TxDetail | null>(null);
  const [editingTx, setEditingTx] = useState<TxDetail | null>(null);
  const [editing, setEditing] = useState<Partial<AccountBalance> | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, txs] = await Promise.all([
        api<Detail>(`/api/accounts/${id}`),
        api<{ rows: TxDetail[]; total: number }>("/api/transactions", { query: { account: id, limit: PAGE } }),
      ]);
      setDetail(d); setRows(txs.rows); setTotal(txs.total);
    } catch (e) {
      toast.error(friendlyError(e));
    }
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  async function more() {
    try {
      const more2 = await api<{ rows: TxDetail[]; total: number }>("/api/transactions", { query: { account: id, limit: PAGE, offset: rows.length } });
      setRows((r) => [...r, ...more2.rows]);
    } catch (e) { toast.error(friendlyError(e)); }
  }

  async function toggleActive() {
    if (!detail) return;
    try {
      await api(`/api/accounts/${id}`, { method: "PATCH", body: { is_active: !detail.account.is_active } });
      toast.success(detail.account.is_active ? t("acc.disabled") : t("acc.enabled"));
      load();
    } catch (e) { toast.error(friendlyError(e)); }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/accounts/${id}`, { method: "DELETE" });
    } catch (e) {
      setBusy(false); setDeleting(false);
      return toast.error(friendlyError(e));
    }
    toast.success(t("acc.deleted"));
    router.replace("/rekening");
  }

  if (loading) return <div className="mx-auto max-w-3xl space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;
  if (!detail) return <EmptyState icon={<Wallet className="h-6 w-6" />} title={t("acc.notFound")} action={<Link href="/rekening"><Button>{t("common.back")}</Button></Link>} />;
  const a = detail.account;
  const s = detail.summary;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/rekening" className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("common.back")}><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{a.name}</h1>
        <button onClick={() => setEditing(a)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" aria-label={t("acc.editAria")}><Pencil className="h-4 w-4" /></button>
      </div>

      <section data-testid="acc-detail-head" className="space-y-4 border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <IconBadge icon={ACCOUNT_TYPE_ICON[a.type]} color={a.color} size="lg" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">{t(ACCOUNT_TYPE_LABEL[a.type])}{!a.is_active && ` · ${t("acc.inactive")}`}</p>
            <p className="tabular text-2xl font-bold">{formatRupiah(a.balance)}</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label={t("acc.statInitial")} value={a.initial_balance} />
          <Stat label={t("common.income")} value={s.income} tone="text-income dark:text-income-dark" />
          <Stat label={t("common.expense")} value={s.expense} tone="text-expense dark:text-expense-dark" />
          <Stat label={t("acc.statTransfer")} value={Number(s.transfer_in) - Number(s.transfer_out)} tone="text-transfer dark:text-transfer-dark" />
        </dl>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Button variant="secondary" onClick={() => setTransfer(true)} disabled={!a.is_active || accounts.length < 2}><ArrowLeftRight className="h-4 w-4" /> {t("common.transfer")}</Button>
          {a.type !== "credit" && <Button variant="secondary" data-testid="adjust-open" onClick={() => setAdjusting(true)} disabled={!a.is_active}><Scale className="h-4 w-4" /> {t("acc.adjust")}</Button>}
          <Button variant="secondary" onClick={toggleActive}><Power className="h-4 w-4" /> {a.is_active ? t("acc.deactivate") : t("acc.activate")}</Button>
          <Button variant="secondary" className="col-span-2 text-red-600 sm:col-span-1" onClick={() => setDeleting(true)}><Trash2 className="h-4 w-4" /> {t("common.delete")}</Button>
        </div>
      </section>

      {a.type === "credit" && <CardDetails accountId={a.id} balance={Number(a.balance)} />}
      {a.type === "credit" && <CardStatements accountId={a.id} />}
      {a.type === "credit" ? (
        <section data-testid="acc-detail-pockets" className="border-b border-slate-200/70 pb-5 dark:border-slate-800"><ReservationsSection account={a} accounts={accounts} pockets={pockets} /></section>
      ) : (
        <section data-testid="acc-detail-pockets" className="space-y-4 border-b border-slate-200/70 pb-5 dark:border-slate-800">
          <AllocationSummary account={a} />
          <PocketsSection account={a} pockets={pockets.filter((p) => p.account_id === a.id)} onChanged={load} />
        </section>
      )}

      {a.type !== "credit" && <AdjustmentHistory accountId={a.id} />}

      <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("acc.history", { n: total })}</h2>
      <div data-testid="acc-detail-history">
        {rows.length === 0 ? <EmptyState icon={<Wallet className="h-5 w-5" />} title={t("acc.noTx")} /> : (
          <ul className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
            {rows.map((tx) => (
              <li key={tx.id}>
                <button onClick={() => setSelected(tx)} className="flex w-full items-center gap-3 py-3 text-left">
                  <TxLeadIcon tx={tx} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{tx.description || tx.category_name || t(KIND_LABEL[tx.kind])}</p>
                    <p className="truncate text-xs text-slate-500">{t(KIND_LABEL[tx.kind])} · {formatDateTime(tx.occurred_at)}</p>
                  </div>
                  <p className={cn("tabular shrink-0 text-sm font-semibold", AMOUNT_COLOR[tx.kind])}>
                    {KIND_SIGN[tx.kind] > 0 ? "+" : "−"}{formatRupiah(tx.amount)}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {rows.length < total && <Button variant="secondary" className="w-full" onClick={more}>{t("acc.more", { n: total - rows.length })}</Button>}

      <TxDetailModal tx={selected} onClose={() => setSelected(null)} onEdit={(tx) => { setSelected(null); setEditingTx(tx); }} />
      <TransactionModal open={!!editingTx} editTx={editingTx} onClose={() => setEditingTx(null)} />
      <AccountForm value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <AdjustModal open={adjusting} account={a} onClose={() => setAdjusting(false)} onDone={() => { setAdjusting(false); emitDataChanged(); load(); }} />
      <TransferModal open={transfer} onClose={() => setTransfer(false)} accounts={accounts} pockets={pockets} defaultFrom={id} onDone={load} />
      <ConfirmDialog open={deleting} danger loading={busy} title={t("acc.deleteTitle", { name: a.name })} confirmLabel={t("common.delete")}
        message={a.tx_count > 0 ? t("acc.deleteUsed") : t("acc.deleteUnused")}
        onConfirm={remove} onCancel={() => setDeleting(false)} />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-slate-500">{label}</dt>
      <dd className={cn("tabular truncate font-semibold", tone)}>{formatRupiah(value)}</dd>
    </div>
  );
}

function AdjustModal({ open, account, onClose, onDone }: { open: boolean; account: AccountBalance; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [actual, setActual] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setActual(Math.max(0, Number(account.balance))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const plan = adjustmentPlan({ balance: Number(account.balance), initial_balance: Number(account.initial_balance), pockets_total: Number(account.pockets_total ?? 0) }, actual);
  async function save() {
    if (plan.diff === 0) return onClose();
    setBusy(true);
    try {
      await api(`/api/accounts/${account.id}`, { method: "PATCH", body: { initial_balance: plan.newInitial } });
      toast.success(t("acc.adjust.done"));
      onDone();
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }
  return (
    <Modal open={open} onClose={onClose} title={t("acc.adjust.title", { name: account.name })}>
      <div className="space-y-4" data-testid="adjust-form">
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("acc.adjust.intro")}</p>
        <p className="tabular text-sm">{t("acc.adjust.current")}: <b>{formatRupiah(account.balance)}</b></p>
        <AmountField id="adj-actual" label={t("acc.adjust.actual")} value={actual} onChange={setActual} autoFocus />
        <p data-testid="adjust-diff" className={cn("tabular text-sm font-semibold", plan.diff > 0 && "text-income dark:text-income-dark", plan.diff < 0 && "text-expense dark:text-expense-dark")}>
          {plan.diff === 0 ? t("acc.adjust.same") : t("acc.adjust.diff", { amt: `${plan.diff > 0 ? "+" : "−"}${formatRupiah(Math.abs(plan.diff))}` })}
        </p>
        {plan.overallocated > 0 && <p className="text-sm text-warning dark:text-warning-dark">{t("acc.adjust.over", { amt: formatRupiah(plan.overallocated) })}</p>}
        <p className="text-xs text-slate-500">{t("acc.adjust.note")}</p>
        <Button className="w-full" onClick={save} loading={busy} disabled={plan.diff === 0} data-testid="adjust-save">{t("acc.adjust.save")}</Button>
      </div>
    </Modal>
  );
}

interface Adj { id: string; old_initial: number; new_initial: number; diff: number; created_at: string }

/** Riwayat penyesuaian saldo (catatan audit; bukan pemasukan/pengeluaran). Tampil hanya bila pernah ada. */
function AdjustmentHistory({ accountId }: { accountId: string }) {
  const t = useT();
  const [items, setItems] = useState<Adj[]>([]);
  const load = useCallback(() => { api<{ adjustments: Adj[] }>(`/api/accounts/${accountId}/adjustments`).then((r) => setItems(r.adjustments)).catch(() => {}); }, [accountId]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);
  if (items.length === 0) return null;
  return (
    <section data-testid="adjust-history" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
      <h2 className="px-1 pb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("acc.adjust.history")}</h2>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="text-xs text-slate-500">{formatDateTime(a.created_at)}</span>
            <span className={cn("tabular font-semibold", a.diff > 0 ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>{a.diff > 0 ? "+" : "−"}{formatRupiah(Math.abs(a.diff))}</span>
          </li>
        ))}
      </ul>
      <p className="px-1 pt-2 text-xs text-slate-500">{t("acc.adjust.historyNote")}</p>
    </section>
  );
}
