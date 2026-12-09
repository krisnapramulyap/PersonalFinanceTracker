"use client";
import { useCallback, useEffect, useState } from "react";
import { HandCoins, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AccountSelect, AmountField, DueBadge, Segmented, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { dueInfo } from "@/lib/recurring";
import { SplitBillModal } from "@/components/split-bill-modal";
import { cn, friendlyError, newClientRef } from "@/lib/utils";

type Dir = "payable" | "receivable";
interface Debt {
  id: string; direction: Dir; person_name: string; amount: number; paid_amount: number; remaining_amount: number;
  account_id: string | null; occurred_at: string; due_date: string | null; description: string | null; status: "unpaid" | "partial" | "paid";
}
interface Payment { id: string; amount: number; paid_at: string; note: string | null; account_name: string | null }

const COPY: Record<Dir, { tab: MsgKey; title: MsgKey; person: MsgKey; payVerb: MsgKey; total: MsgKey; empty: MsgKey; record: MsgKey }> = {
  payable: { tab: "dt.tabPayable", title: "dt.titlePayable", person: "dt.personPayable", payVerb: "dt.verbPayable", total: "dt.totalPayable", empty: "dt.emptyPayable", record: "dt.recordPayable" },
  receivable: { tab: "dt.tabReceivable", title: "dt.titleReceivable", person: "dt.personReceivable", payVerb: "dt.verbReceivable", total: "dt.totalReceivable", empty: "dt.emptyReceivable", record: "dt.recordReceivable" },
};

export function DebtsView() {
  const t = useT();
  const [dir, setDir] = useState<Dir>("payable");
  const [showPaid, setShowPaid] = useState(false);
  const [rows, setRows] = useState<Debt[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [open, setOpen] = useState<Debt | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ rows: Debt[] }>("/api/debts", { query: { direction: dir } })).rows);
    } catch (e) { toast.error(friendlyError(e)); }
  }, [dir]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useDataChanged(load);

  const active = (rows ?? []).filter((d) => d.status !== "paid");
  const paid = (rows ?? []).filter((d) => d.status === "paid");
  const totalRemaining = active.reduce((s, d) => s + Number(d.remaining_amount), 0);
  const c = COPY[dir];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("dt.title")}</h1>
        <Button variant="secondary" onClick={() => setSplitting(true)} data-testid="sb-open">{t("sb.btn")}</Button>
        <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>
      <Segmented items={[{ key: "payable", label: t(COPY.payable.tab) }, { key: "receivable", label: t(COPY.receivable.tab) }]} value={dir} onChange={setDir} />

      <section data-testid="dt-summary" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t(c.total)}</p>
        <p className={cn("tabular mt-1 text-2xl font-bold", dir === "payable" ? "text-expense dark:text-expense-dark" : "text-income dark:text-income-dark")}>{formatRupiah(totalRemaining)}</p>
        <p className="mt-1 text-xs text-slate-500">{t("dt.note")}</p>
      </section>

      {rows === null ? <Skeleton className="h-40" /> : active.length === 0 ? (
        <Card><EmptyState icon={<HandCoins className="h-6 w-6" />} title={t(c.empty)} action={<Button onClick={() => setAdding(true)}>{t(c.record)}</Button>} /></Card>
      ) : (
        <ul data-testid="dt-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">{active.map((d) => <DebtCard key={d.id} d={d} onClick={() => setOpen(d)} />)}</ul>
      )}

      {paid.length > 0 && (
        <section>
          <button onClick={() => setShowPaid((v) => !v)} className="px-1 text-sm font-medium text-brand-700 dark:text-brand-400">
            {showPaid ? t("dt.hidePaid", { n: paid.length }) : t("dt.showPaid", { n: paid.length })}
          </button>
          {showPaid && <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-200/70 opacity-80 dark:divide-slate-800 dark:border-slate-800">{paid.map((d) => <DebtCard key={d.id} d={d} onClick={() => setOpen(d)} />)}</ul>}
        </section>
      )}

      <DebtForm open={adding} defaultDir={dir} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
      <SplitBillModal open={splitting} onClose={() => setSplitting(false)} onSaved={() => { setSplitting(false); load(); }} />
      <DebtDetail debt={open} onClose={() => setOpen(null)} onChanged={() => { load(); }} />
    </div>
  );
}

function DebtCard({ d, onClick }: { d: Debt; onClick: () => void }) {
  const t = useT();
  const pct = Math.min(100, Math.round((Number(d.paid_amount) / Number(d.amount)) * 100));
  const due = d.status !== "paid" ? dueInfo(t, d.due_date) : null;
  return (
    <li>
      <button onClick={onClick} className="w-full py-4 text-left">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{d.person_name}</p>
            <p className="truncate text-xs text-slate-500">{d.description || formatDate(d.occurred_at)}</p>
          </div>
          <div className="text-right">
            <p className="tabular font-semibold">{formatRupiah(d.remaining_amount)}</p>
            <p className="text-xs text-slate-500">{t("dt.ofAmount", { amt: formatRupiah(d.amount) })}</p>
          </div>
        </div>
        <div role="progressbar" aria-label={d.person_name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>{d.status === "paid" ? t("dt.paid") : d.status === "partial" ? t("dt.partial", { pct }) : t("dt.unpaid")}</span>
          {due && d.due_date ? <span className="flex items-center gap-1.5">{t("dt.dueOn", { date: formatDate(d.due_date, { day: "numeric", month: "short" }) })} <DueBadge {...due} /></span> : null}
        </div>
      </button>
    </li>
  );
}

function DebtForm({ open, defaultDir, onClose, onSaved }: { open: boolean; defaultDir: Dir; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { accounts } = useRef2(false);
  const [dir, setDir] = useState<Dir>(defaultDir);
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [due, setDue] = useState("");
  const [desc, setDesc] = useState("");
  const [moveCash, setMoveCash] = useState(false);
  const [account, setAccount] = useState("");
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  useEffect(() => {
    if (!open) return;
    setDir(defaultDir); setPerson(""); setAmount(0); setDue(""); setDesc(""); setMoveCash(false);
    setDate(toDateInput(new Date())); setRef(newClientRef());
  }, [open, defaultDir]);
  useEffect(() => { if (accounts[0]) setAccount((cur) => cur || accounts[0].id); }, [accounts]); // update fungsional: jangan menimpa pilihan pengguna

  async function save() {
    if (!person.trim()) return toast.error(t("dt.nameReq"));
    if (amount <= 0) return toast.error(t("dt.amountPos"));
    if (moveCash && !account) return toast.error(t("dt.pickAccount"));
    setSaving(true);
    try {
      await api("/api/debts", {
        body: {
          direction: dir, person_name: person.trim(), amount, account_id: moveCash ? account : null,
          occurred_at: new Date(`${date}T12:00`).toISOString(), due_date: due || null, description: desc.trim() || null, client_ref: ref,
        },
      });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success(t("dt.saved"));
    emitDataChanged();
    onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} title={t("dt.formTitle")}>
      <div className="space-y-4">
        <Segmented items={[{ key: "payable", label: t("dt.iOwe") }, { key: "receivable", label: t("dt.theyOwe") }]} value={dir} onChange={setDir} />
        <Field label={t(COPY[dir].person)} htmlFor="db-person"><Input id="db-person" maxLength={80} value={person} onChange={(e) => setPerson(e.target.value)} autoFocus /></Field>
        <AmountField id="db-amount" label={t("common.amount")} value={amount} onChange={setAmount} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("common.date")} htmlFor="db-date"><Input id="db-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={t("dt.dueDate")} htmlFor="db-due"><Input id="db-due" type="date" min={date} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        </div>
        <Field label={t("dt.descOpt")} htmlFor="db-desc"><Input id="db-desc" maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={moveCash} onChange={(e) => setMoveCash(e.target.checked)} />
            <span>
              <span className="font-medium">{dir === "payable" ? t("dt.cashIn") : t("dt.cashOut")}</span>
              <span className="block text-xs text-slate-500">{t("dt.cashNote")}</span>
            </span>
          </label>
          {moveCash && <div className="mt-3"><AccountSelect id="db-acc" label={t("common.account")} accounts={accounts} value={account} onChange={setAccount} /></div>}
        </div>
        <Button className="w-full" onClick={save} loading={saving}>{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

function DebtDetail({ debt, onClose, onChanged }: { debt: Debt | null; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const { accounts } = useRef2(false);
  const [data, setData] = useState<{ debt: Debt; payments: Payment[] } | null>(null);
  const [amount, setAmount] = useState(0);
  const [account, setAccount] = useState("");
  const [paying, setPaying] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [delPay, setDelPay] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  const id = debt?.id;
  const load = useCallback(async () => {
    if (!id) return;
    try { setData(await api(`/api/debts/${id}`)); } catch (e) { toast.error(friendlyError(e)); }
  }, [id]);
  useEffect(() => { setData(null); setAmount(0); setRef(newClientRef()); load(); }, [load]);
  useEffect(() => { if (accounts[0]) setAccount((cur) => cur || accounts[0].id); }, [accounts]); // update fungsional: jangan menimpa pilihan pengguna

  const d = data?.debt ?? debt;
  if (!d) return <Modal open={false} onClose={onClose} title="" children={null} />;
  const copy = COPY[d.direction];
  const remaining = Number(d.remaining_amount);

  async function pay(useAccount: boolean) {
    if (!d) return;
    const value = amount || remaining;
    if (value <= 0) return toast.error(t("dt.amountPos"));
    if (value > remaining) return toast.error(t("dt.exceeds", { amt: formatRupiah(remaining) }));
    setPaying(true);
    try {
      await api(`/api/debts/${d.id}/payments`, { body: { amount: value, account_id: useAccount ? account : null, client_ref: ref } });
    } catch (e) {
      setPaying(false);
      return toast.error(friendlyError(e));
    }
    setPaying(false);
    setAmount(0); setRef(newClientRef());
    toast.success(d.direction === "payable" ? t("dt.payRecorded") : t("dt.recvRecorded"));
    emitDataChanged(); onChanged(); load();
  }

  async function removeDebt() {
    if (!d) return;
    setBusy(true);
    try { await api(`/api/debts/${d.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setConfirmDel(false);
    toast.success(t("dt.deleted"));
    emitDataChanged(); onChanged(); onClose();
  }

  async function removePayment() {
    if (!delPay) return;
    setBusy(true);
    try { await api(`/api/debt-payments/${delPay.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setDelPay(null);
    toast.success(t("dt.payCancelled"));
    emitDataChanged(); onChanged(); load();
  }

  return (
    <>
      <Modal open={!!debt} onClose={onClose} title={t("dt.detailTitle", { kind: t(copy.title), name: d.person_name })}>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Mini label={t("common.total")} value={d.amount} />
            <Mini label={t("dt.paidTotal")} value={d.paid_amount} />
            <Mini label={t("dt.remaining")} value={d.remaining_amount} strong />
          </div>
          {d.due_date && d.status !== "paid" && <p className="text-sm text-slate-600 dark:text-slate-300">{t("dt.dueOn", { date: formatDate(d.due_date) })}</p>}
          {d.description && <p className="text-sm text-slate-600 dark:text-slate-300">{d.description}</p>}

          {remaining > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <AmountField id="dp-amount" label={t("dt.amountLabel", { verb: t(copy.payVerb).toLowerCase(), amt: formatRupiah(remaining) })} value={amount} onChange={setAmount} />
              <AccountSelect id="dp-acc" label={d.direction === "payable" ? t("dt.payFrom") : t("dt.recvAt")} accounts={accounts} value={account} onChange={setAccount} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button onClick={() => pay(true)} loading={paying} disabled={!account}>{t(amount ? "dt.payPartial" : "dt.payFull", { verb: t(copy.payVerb) })}</Button>
                <Button variant="secondary" onClick={() => pay(false)} loading={paying}>{t("dt.noCash")}</Button>
              </div>
              <p className="text-xs text-slate-500">{t("dt.noCashNote")}</p>
            </div>
          )}

          <div>
            <h3 className="mb-1.5 text-sm font-semibold">{t("dt.history")}</h3>
            {!data ? <Skeleton className="h-12" /> : data.payments.length === 0 ? <p className="text-sm text-slate-500">{t("dt.noPayments")}</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="tabular text-sm font-medium">{formatRupiah(p.amount)}</p>
                      <p className="truncate text-xs text-slate-500">{formatDateTime(p.paid_at)} · {p.account_name ?? t("dt.noCashLabel")}{p.note ? ` · ${p.note}` : ""}</p>
                    </div>
                    <button onClick={() => setDelPay(p)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40" aria-label={t("dt.cancelPay")}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button variant="secondary" className="w-full text-red-600" onClick={() => setConfirmDel(true)}><Trash2 className="h-4 w-4" /> {t("dt.deleteThis", { kind: t(copy.title).toLowerCase() })}</Button>
        </div>
      </Modal>
      <ConfirmDialog open={confirmDel} danger loading={busy} title={t("dt.deleteTitle", { kind: t(copy.title).toLowerCase(), name: d.person_name })} confirmLabel={t("common.delete")}
        message={t("dt.deleteMsg")}
        onConfirm={removeDebt} onCancel={() => setConfirmDel(false)} />
      <ConfirmDialog open={!!delPay} danger loading={busy} title={t("dt.cancelTitle")} confirmLabel={t("dt.cancelBtn")}
        message={t("dt.cancelMsg", { amt: delPay ? formatRupiah(delPay.amount) : "" })}
        onConfirm={removePayment} onCancel={() => setDelPay(null)} />
    </>
  );
}

function Mini({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={cn("tabular truncate text-sm", strong ? "font-bold" : "font-medium")}>{formatRupiah(value)}</p>
    </div>
  );
}
