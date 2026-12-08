"use client";
import { categoryLabel, sortWithChildren } from "@/lib/category-keys";
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconBadge } from "@/components/category-icon";
import { AccountSelect, AmountField, DueBadge, Segmented, useRef2 } from "@/components/forms";
import { PayModal, type PayTarget } from "@/components/pay-modal";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Select, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { BILL_TYPE_ICON, BILL_TYPE_LABEL, dueInfo, FREQ_LABEL } from "@/lib/recurring";
import { friendlyError } from "@/lib/utils";

interface Bill {
  id: string; name: string; bill_type: string; amount: number; next_due_date: string; frequency: "once" | "weekly" | "monthly" | "yearly";
  account_id: string | null; account_name: string | null; category_id: string | null; total_installments: number | null;
  paid_installments: number; remind_days_before: number; is_active: boolean; note: string | null; last_paid_at: string | null;
}
interface BillPayment { id: string; amount: number; occurred_at: string; period_date: string | null; account_name: string }

export function BillsView() {
  const t = useT();
  const { accounts } = useRef2(false);
  const [tab, setTab] = useState<"active" | "done">("active");
  const [rows, setRows] = useState<Bill[] | null>(null);
  const [editing, setEditing] = useState<Partial<Bill> | null>(null);
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [detail, setDetail] = useState<Bill | null>(null);

  const load = useCallback(async () => {
    try { setRows((await api<{ rows: Bill[] }>("/api/bills")).rows); } catch (e) { toast.error(friendlyError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  const list = (rows ?? []).filter((b) => (tab === "active" ? b.is_active : !b.is_active));
  const monthTotal = (rows ?? []).filter((b) => b.is_active && b.frequency === "monthly").reduce((s, b) => s + Number(b.amount), 0);
  const nextBill = (rows ?? []).find((b) => b.is_active);

  const payTarget = (b: Bill): PayTarget => ({
    endpoint: `/api/bills/${b.id}/pay`, title: b.name, amount: Number(b.amount), periodDate: b.next_due_date, accountId: b.account_id,
    hint: b.total_installments && b.paid_installments + 1 >= b.total_installments ? t("bl.hintLast") : t("bl.hintNext"),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("bl.title")}</h1>
        <Button onClick={() => setEditing({ bill_type: "other", frequency: "monthly", next_due_date: toDateInput(new Date()), remind_days_before: 3 })}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>

      <section data-testid="bl-summary" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t("bl.monthly")}</p>
        <p className="tabular mt-1 text-2xl font-bold">{formatRupiah(monthTotal)}</p>
        {nextBill && <p className="mt-1 text-xs text-slate-500">{t("bl.next", { name: nextBill.name, date: formatDate(nextBill.next_due_date) })}</p>}
        <p className="mt-1 text-xs text-slate-500">{t("bl.note")}</p>
      </section>

      <Segmented items={[{ key: "active", label: t("bl.tabActive") }, { key: "done", label: t("bl.tabDone") }]} value={tab} onChange={setTab} />

      {rows === null ? <Skeleton className="h-40" /> : list.length === 0 ? (
        <Card><EmptyState icon={<Receipt className="h-6 w-6" />} title={tab === "active" ? t("bl.emptyActive") : t("bl.emptyDone")}
          description={tab === "active" ? t("bl.emptyDesc") : undefined} /></Card>
      ) : (
        <ul data-testid="bl-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
          {list.map((b) => {
            const due = b.is_active ? dueInfo(t, b.next_due_date, b.remind_days_before) : null;
            return (
              <li key={b.id} className="py-4">
                <button onClick={() => setDetail(b)} className="flex w-full items-center gap-3 text-left">
                  <IconBadge icon={BILL_TYPE_ICON[b.bill_type]} color="#6366f1" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{b.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {t(BILL_TYPE_LABEL[b.bill_type])} · {t(FREQ_LABEL[b.frequency])}
                      {b.total_installments ? ` · ${t("bl.installment", { paid: b.paid_installments, total: b.total_installments })}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular font-semibold">{formatRupiah(b.amount)}</p>
                    {due && <DueBadge {...due} />}
                  </div>
                </button>
                {b.total_installments ? (
                  <div role="progressbar" aria-label={b.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((b.paid_installments / b.total_installments) * 100))} className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (b.paid_installments / b.total_installments) * 100)}%` }} />
                  </div>
                ) : null}
                {b.is_active && (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">{t("rc.dueOn", { date: formatDate(b.next_due_date) })}</p>
                    <Button className="h-9" onClick={() => setPaying(payTarget(b))}>{t("rc.pay")}</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <BillForm value={editing} accounts={accounts} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <PayModal target={paying} accounts={accounts} onClose={() => setPaying(null)} onPaid={load} />
      <BillDetail bill={detail} onClose={() => setDetail(null)} onEdit={(b) => { setDetail(null); setEditing(b); }} onChanged={load}
        onPay={(b) => { setDetail(null); setPaying(payTarget(b)); }} />
    </div>
  );
}

function BillForm({ value, accounts, onClose, onSaved }: { value: Partial<Bill> | null; accounts: ReturnType<typeof useRef2>["accounts"]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { categories } = useRef2(false);
  const [f, setF] = useState<Partial<Bill>>({});
  const [installment, setInstallment] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (value) { setF(value); setInstallment(!!value.total_installments); } }, [value]);
  const set = <K extends keyof Bill>(k: K, v: Bill[K] | undefined) => setF((p) => ({ ...p, [k]: v }));

  async function save() {
    if (!value) return;
    if (!f.name?.trim()) return toast.error(t("bl.nameReq"));
    if (!f.amount || f.amount <= 0) return toast.error(t("bl.amountPos"));
    if (!f.next_due_date) return toast.error(t("bl.dueReq"));
    const total = installment ? f.total_installments ?? null : null;
    if (installment && (!total || total < 1)) return toast.error(t("bl.totalReq"));
    const paid = f.paid_installments ?? 0;
    if (total && paid > total) return toast.error(t("bl.paidOver"));
    const body = {
      name: f.name.trim(), bill_type: f.bill_type ?? "other", amount: f.amount, next_due_date: f.next_due_date,
      frequency: installment && f.frequency === "once" ? "monthly" : f.frequency ?? "monthly", account_id: f.account_id || null,
      category_id: f.category_id || null, total_installments: total, remind_days_before: f.remind_days_before ?? 3, note: f.note?.trim() || null,
    };
    setSaving(true);
    try {
      if (value.id) await api(`/api/bills/${value.id}`, { method: "PATCH", body });
      else await api("/api/bills", { body: { ...body, paid_installments: installment ? paid : 0 } });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success(t("bl.saved"));
    emitDataChanged();
    onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("bl.formEdit") : t("bl.formNew")}>
      <div className="space-y-4">
        <Field label={t("bl.name")} htmlFor="bl-name"><Input id="bl-name" maxLength={80} placeholder={t("bl.namePh")} value={f.name ?? ""} onChange={(e) => set("name", e.target.value)} autoFocus /></Field>
        <Field label={t("common.type")} htmlFor="bl-type">
          <Select id="bl-type" value={f.bill_type ?? "other"} onChange={(e) => set("bill_type", e.target.value)}>
            {Object.entries(BILL_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
          </Select>
        </Field>
        <AmountField id="bl-amount" label={t("rc.perPeriodAmount")} value={f.amount ?? 0} onChange={(n) => set("amount", n)} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("bl.nextDue")} htmlFor="bl-due"><Input id="bl-due" type="date" value={f.next_due_date ?? ""} onChange={(e) => set("next_due_date", e.target.value)} /></Field>
          <Field label={t("bl.repeat")} htmlFor="bl-freq">
            <Select id="bl-freq" value={f.frequency ?? "monthly"} onChange={(e) => set("frequency", e.target.value as Bill["frequency"])}>
              {Object.entries(FREQ_LABEL).filter(([k]) => !(installment && k === "once")).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </Select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={installment} onChange={(e) => setInstallment(e.target.checked)} /> {t("bl.isInstallment")}
        </label>
        {installment && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("bl.total")} htmlFor="bl-total"><Input id="bl-total" type="number" min={1} max={600} inputMode="numeric" value={f.total_installments ?? ""} onChange={(e) => set("total_installments", e.target.value ? Number(e.target.value) : null)} /></Field>
            {!value?.id && <Field label={t("bl.alreadyPaid")} htmlFor="bl-paid" hint={t("bl.alreadyHint")}><Input id="bl-paid" type="number" min={0} inputMode="numeric" value={f.paid_installments ?? 0} onChange={(e) => set("paid_installments", Number(e.target.value))} /></Field>}
          </div>
        )}
        <AccountSelect id="bl-acc" label={t("rc.accountField")} accounts={accounts} value={f.account_id ?? ""} onChange={(v) => set("account_id", v || null)} noneLabel={t("rc.pickOnPay")} />
        <Field label={t("rc.categoryOpt")} htmlFor="bl-cat">
          <Select id="bl-cat" value={f.category_id ?? ""} onChange={(e) => set("category_id", e.target.value || null)}>
            <option value="">{t("rc.noCategory")}</option>
            {sortWithChildren(categories.filter((c) => c.kind === "expense")).map((c) => <option key={c.id} value={c.id}>{categoryLabel(c, categories)}</option>)}
          </Select>
        </Field>
        <Field label={t("rc.remindBefore")} htmlFor="bl-rem">
          <Select id="bl-rem" value={String(f.remind_days_before ?? 3)} onChange={(e) => set("remind_days_before", Number(e.target.value))}>
            {[0, 1, 2, 3, 5, 7, 14].map((n) => <option key={n} value={n}>{n === 0 ? t("rc.onDay") : t("rc.daysBefore", { n })}</option>)}
          </Select>
        </Field>
        <Field label={t("rc.noteOpt")} htmlFor="bl-note"><Input id="bl-note" maxLength={500} value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} /></Field>
        <Button className="w-full" onClick={save} loading={saving}>{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

function BillDetail({ bill, onClose, onEdit, onPay, onChanged }: { bill: Bill | null; onClose: () => void; onEdit: (b: Bill) => void; onPay: (b: Bill) => void; onChanged: () => void }) {
  const t = useT();
  const [payments, setPayments] = useState<BillPayment[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = bill?.id;
  useEffect(() => {
    setPayments(null);
    if (!id) return;
    api<{ payments: BillPayment[] }>(`/api/bills/${id}`).then((r) => setPayments(r.payments)).catch(() => setPayments([]));
  }, [id]);

  async function remove() {
    if (!bill) return;
    setBusy(true);
    try { await api(`/api/bills/${bill.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setConfirm(false);
    toast.success(t("bl.deleted"));
    emitDataChanged(); onChanged(); onClose();
  }

  return (
    <>
      <Modal open={!!bill} onClose={onClose} title={bill?.name ?? ""}>
        {bill && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info label={t("bl.amount")} value={formatRupiah(bill.amount)} />
              <Info label={t("bl.dueLabel")} value={bill.is_active ? formatDate(bill.next_due_date) : t("bl.done")} />
              <Info label={t("bl.repeat")} value={t(FREQ_LABEL[bill.frequency])} />
              <Info label={t("common.account")} value={bill.account_name ?? t("rc.pickOnPayShort")} />
              {bill.total_installments ? <Info label={t("bl.installments")} value={t("bl.ofTotal", { paid: bill.paid_installments, total: bill.total_installments })} /> : null}
              {bill.total_installments ? <Info label={t("bl.remainingInst")} value={formatRupiah(Math.max(0, bill.total_installments - bill.paid_installments) * Number(bill.amount))} /> : null}
            </div>
            {bill.note && <p className="text-sm text-slate-600 dark:text-slate-300">{bill.note}</p>}
            <div className="grid grid-cols-2 gap-2">
              {bill.is_active && <Button onClick={() => onPay(bill)}>{t("rc.pay")}</Button>}
              <Button variant="secondary" onClick={() => onEdit(bill)}><Pencil className="h-4 w-4" /> {t("common.edit")}</Button>
            </div>
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">{t("rc.payHistory")}</h3>
              {payments === null ? <Skeleton className="h-12" /> : payments.length === 0 ? <p className="text-sm text-slate-500">{t("rc.noPayments")}</p> : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate">{p.period_date ? t("rc.period", { date: formatDate(p.period_date) }) : t("rc.payment")}</p>
                        <p className="truncate text-xs text-slate-500">{formatDateTime(p.occurred_at)} · {p.account_name}</p>
                      </div>
                      <p className="tabular font-semibold text-expense dark:text-expense-dark">−{formatRupiah(p.amount)}</p>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-slate-500">{t("bl.wrongHint")}</p>
            </div>
            <Button variant="secondary" className="w-full text-red-600" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /> {t("bl.delete")}</Button>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={confirm} danger loading={busy} title={t("rc.deleteConfirm", { name: bill?.name ?? "" })} confirmLabel={t("common.delete")}
        message={t("bl.deleteMsg")} onConfirm={remove} onCancel={() => setConfirm(false)} />
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="truncate font-medium">{value}</p></div>;
}
