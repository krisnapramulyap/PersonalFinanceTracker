"use client";
import { categoryLabel, sortWithChildren } from "@/lib/category-keys";
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Power, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconBadge } from "@/components/category-icon";
import { AccountSelect, AmountField, DueBadge, useRef2 } from "@/components/forms";
import { PayModal, type PayTarget } from "@/components/pay-modal";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Select, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { dueInfo, monthlyEquivalent, PERIOD_LABEL, PERIOD_UNIT, yearlyEquivalent } from "@/lib/recurring";
import { cn, friendlyError } from "@/lib/utils";

interface Sub {
  id: string; name: string; amount: number; period: "weekly" | "monthly" | "yearly"; next_payment_date: string;
  account_id: string | null; account_name: string | null; category_id: string | null; auto_record: boolean;
  remind_days_before: number; is_active: boolean; note: string | null; last_paid_at: string | null;
}
interface SubPayment { id: string; amount: number; occurred_at: string; period_date: string | null; account_name: string; source: string }

export function SubscriptionsView() {
  const t = useT();
  const { accounts } = useRef2(false);
  const [rows, setRows] = useState<Sub[] | null>(null);
  const [editing, setEditing] = useState<Partial<Sub> | null>(null);
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [detail, setDetail] = useState<Sub | null>(null);

  const load = useCallback(async () => {
    try {
      // catat dulu langganan otomatis yang sudah jatuh tempo (aman diulang, tanpa duplikat)
      const r = await api<{ recorded: number }>("/api/subscriptions/process", { method: "POST", query: { today: toDateInput(new Date()) } }).catch(() => ({ recorded: 0 }));
      if (r.recorded > 0) { toast.success(t("sb.autoRecorded", { n: r.recorded })); emitDataChanged(); }
      setRows((await api<{ rows: Sub[] }>("/api/subscriptions")).rows);
    } catch (e) { toast.error(friendlyError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataChanged(() => { api<{ rows: Sub[] }>("/api/subscriptions").then((r) => setRows(r.rows)).catch(() => {}); });

  const active = (rows ?? []).filter((s) => s.is_active);
  const inactive = (rows ?? []).filter((s) => !s.is_active);
  const monthly = active.reduce((sum, s) => sum + monthlyEquivalent(Number(s.amount), s.period), 0);
  const yearly = active.reduce((sum, s) => sum + yearlyEquivalent(Number(s.amount), s.period), 0);

  const payTarget = (s: Sub): PayTarget => ({
    endpoint: `/api/subscriptions/${s.id}/pay`, title: s.name, amount: Number(s.amount), periodDate: s.next_payment_date, accountId: s.account_id,
    hint: t("sb.hint"),
  });

  const refresh = () => { api<{ rows: Sub[] }>("/api/subscriptions").then((r) => setRows(r.rows)).catch(() => {}); };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("sb.title")}</h1>
        <Button onClick={() => setEditing({ period: "monthly", next_payment_date: toDateInput(new Date()), auto_record: false, remind_days_before: 2 })}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>

      <div data-testid="sb-summary" className="grid grid-cols-2 gap-3 border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <div><p className="text-xs text-slate-500">{t("sb.perMonth")}</p><p className="tabular mt-1 text-lg font-bold sm:text-2xl">{formatRupiah(Math.round(monthly))}</p></div>
        <div><p className="text-xs text-slate-500">{t("sb.perYear")}</p><p className="tabular mt-1 text-lg font-bold sm:text-2xl">{formatRupiah(Math.round(yearly))}</p></div>
      </div>

      {rows === null ? <Skeleton className="h-40" /> : rows.length === 0 ? (
        <Card><EmptyState icon={<Repeat className="h-6 w-6" />} title={t("sb.empty")} description={t("sb.emptyDesc")} /></Card>
      ) : (
        <>
          <ul data-testid="sb-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">{active.map((s) => <SubCard key={s.id} s={s} onOpen={() => setDetail(s)} onPay={() => setPaying(payTarget(s))} />)}</ul>
          {inactive.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("rc.inactive")}</h2>
              <ul className="divide-y divide-slate-100 border-y border-slate-200/70 opacity-70 dark:divide-slate-800 dark:border-slate-800">{inactive.map((s) => <SubCard key={s.id} s={s} onOpen={() => setDetail(s)} />)}</ul>
            </section>
          )}
        </>
      )}

      <SubForm value={editing} accounts={accounts} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
      <PayModal target={paying} accounts={accounts} onClose={() => setPaying(null)} onPaid={refresh} />
      <SubDetail sub={detail} onClose={() => setDetail(null)} onChanged={refresh} onEdit={(s) => { setDetail(null); setEditing(s); }} onPay={(s) => { setDetail(null); setPaying(payTarget(s)); }} />
    </div>
  );
}

function SubCard({ s, onOpen, onPay }: { s: Sub; onOpen: () => void; onPay?: () => void }) {
  const t = useT();
  const due = s.is_active ? dueInfo(t, s.next_payment_date, s.remind_days_before) : null;
  return (
    <li className="py-4">
      <button onClick={onOpen} className="flex w-full items-center gap-3 text-left">
        <IconBadge icon="repeat" color="#8b5cf6" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{s.name}</p>
          <p className="truncate text-xs text-slate-500">{t(PERIOD_LABEL[s.period])}{s.auto_record ? t("sb.autoTag") : ""}</p>
        </div>
        <div className="text-right">
          <p className="tabular font-semibold">{formatRupiah(s.amount)}</p>
          {due && <DueBadge {...due} />}
        </div>
      </button>
      {onPay && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="text-xs text-slate-500">{t("rc.nextOn", { date: formatDate(s.next_payment_date) })}</p>
          <Button className="h-9" variant="secondary" onClick={onPay}>{t("rc.payNow")}</Button>
        </div>
      )}
    </li>
  );
}

function SubForm({ value, accounts, onClose, onSaved }: { value: Partial<Sub> | null; accounts: ReturnType<typeof useRef2>["accounts"]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { categories } = useRef2(false);
  const [f, setF] = useState<Partial<Sub>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) setF(value); }, [value]);
  const set = <K extends keyof Sub>(k: K, v: Sub[K] | undefined) => setF((p) => ({ ...p, [k]: v }));

  async function save() {
    if (!value) return;
    if (!f.name?.trim()) return toast.error(t("sb.nameReq"));
    if (!f.amount || f.amount <= 0) return toast.error(t("sb.amountPos"));
    if (!f.next_payment_date) return toast.error(t("sb.dateReq"));
    if (f.auto_record && !f.account_id) return toast.error(t("sb.accReq"));
    const body = {
      name: f.name.trim(), amount: f.amount, period: f.period ?? "monthly", next_payment_date: f.next_payment_date,
      account_id: f.account_id || null, category_id: f.category_id || null, auto_record: !!f.auto_record,
      remind_days_before: f.remind_days_before ?? 2, note: f.note?.trim() || null,
    };
    setSaving(true);
    try {
      if (value.id) await api(`/api/subscriptions/${value.id}`, { method: "PATCH", body });
      else await api("/api/subscriptions", { body });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success(t("sb.saved"));
    emitDataChanged();
    onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("sb.formEdit") : t("sb.formNew")}>
      <div className="space-y-4">
        <Field label={t("sb.name")} htmlFor="sb-name"><Input id="sb-name" maxLength={80} placeholder={t("sb.namePh")} value={f.name ?? ""} onChange={(e) => set("name", e.target.value)} autoFocus /></Field>
        <AmountField id="sb-amount" label={t("sb.cost")} value={f.amount ?? 0} onChange={(n) => set("amount", n)} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("sb.period")} htmlFor="sb-period">
            <Select id="sb-period" value={f.period ?? "monthly"} onChange={(e) => set("period", e.target.value as Sub["period"])}>
              {Object.entries(PERIOD_LABEL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </Select>
          </Field>
          <Field label={t("sb.nextPay")} htmlFor="sb-next"><Input id="sb-next" type="date" value={f.next_payment_date ?? ""} onChange={(e) => set("next_payment_date", e.target.value)} /></Field>
        </div>
        <AccountSelect id="sb-acc" label={t("pay.fromAcc")} accounts={accounts} value={f.account_id ?? ""} onChange={(v) => set("account_id", v || null)} noneLabel={t("rc.pickOnPay")} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={!!f.auto_record} onChange={(e) => set("auto_record", e.target.checked)} />
          <span><span className="font-medium">{t("sb.auto")}</span>
            <span className="block text-xs text-slate-500">{t("sb.autoHint")}</span></span>
        </label>
        <Field label={t("rc.categoryOpt")} htmlFor="sb-cat">
          <Select id="sb-cat" value={f.category_id ?? ""} onChange={(e) => set("category_id", e.target.value || null)}>
            <option value="">{t("rc.noCategory")}</option>
            {sortWithChildren(categories.filter((c) => c.kind === "expense")).map((c) => <option key={c.id} value={c.id}>{categoryLabel(c, categories)}</option>)}
          </Select>
        </Field>
        <Field label={t("rc.remindBefore")} htmlFor="sb-rem">
          <Select id="sb-rem" value={String(f.remind_days_before ?? 2)} onChange={(e) => set("remind_days_before", Number(e.target.value))}>
            {[0, 1, 2, 3, 5, 7].map((n) => <option key={n} value={n}>{n === 0 ? t("rc.onDay") : t("rc.daysBefore", { n })}</option>)}
          </Select>
        </Field>
        <Button className="w-full" onClick={save} loading={saving}>{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

function SubDetail({ sub, onClose, onEdit, onPay, onChanged }: { sub: Sub | null; onClose: () => void; onEdit: (s: Sub) => void; onPay: (s: Sub) => void; onChanged: () => void }) {
  const t = useT();
  const [payments, setPayments] = useState<SubPayment[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = sub?.id;
  useEffect(() => {
    setPayments(null);
    if (!id) return;
    api<{ payments: SubPayment[] }>(`/api/subscriptions/${id}`).then((r) => setPayments(r.payments)).catch(() => setPayments([]));
  }, [id]);

  async function toggle() {
    if (!sub) return;
    try {
      await api(`/api/subscriptions/${sub.id}`, { method: "PATCH", body: { is_active: !sub.is_active } });
      toast.success(sub.is_active ? t("sb.disabled") : t("sb.enabled"));
      emitDataChanged(); onChanged(); onClose();
    } catch (e) { toast.error(friendlyError(e)); }
  }
  async function remove() {
    if (!sub) return;
    setBusy(true);
    try { await api(`/api/subscriptions/${sub.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setConfirm(false);
    toast.success(t("sb.deleted"));
    emitDataChanged(); onChanged(); onClose();
  }

  return (
    <>
      <Modal open={!!sub} onClose={onClose} title={sub?.name ?? ""}>
        {sub && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-xs text-slate-500">{t("sb.cost2")}</p><p className="font-medium">{formatRupiah(sub.amount)} / {t(PERIOD_UNIT[sub.period])}</p></div>
              <div><p className="text-xs text-slate-500">{t("sb.next")}</p><p className="font-medium">{formatDate(sub.next_payment_date)}</p></div>
              <div><p className="text-xs text-slate-500">{t("common.account")}</p><p className="truncate font-medium">{sub.account_name ?? t("rc.pickOnPayShort")}</p></div>
              <div><p className="text-xs text-slate-500">{t("sb.recording")}</p><p className="font-medium">{sub.auto_record ? t("sb.automatic") : t("sb.manual")}</p></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {sub.is_active && <Button onClick={() => onPay(sub)}>{t("rc.payNow")}</Button>}
              <Button variant="secondary" onClick={() => onEdit(sub)}><Pencil className="h-4 w-4" /> {t("common.edit")}</Button>
              <Button variant="secondary" onClick={toggle} className={cn(sub.is_active ? "" : "col-span-2")}><Power className="h-4 w-4" /> {sub.is_active ? t("sb.deactivate") : t("sb.activate")}</Button>
            </div>
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">{t("rc.payHistory")}</h3>
              {payments === null ? <Skeleton className="h-12" /> : payments.length === 0 ? <p className="text-sm text-slate-500">{t("rc.noPayments")}</p> : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate">{p.period_date ? t("rc.period", { date: formatDate(p.period_date) }) : t("rc.payment")}{p.source === "recurring" ? t("sb.autoSuffix") : ""}</p>
                        <p className="truncate text-xs text-slate-500">{formatDateTime(p.occurred_at)} · {p.account_name}</p>
                      </div>
                      <p className="tabular font-semibold text-expense dark:text-expense-dark">−{formatRupiah(p.amount)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Button variant="secondary" className="w-full text-red-600" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /> {t("sb.delete")}</Button>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={confirm} danger loading={busy} title={t("rc.deleteConfirm", { name: sub?.name ?? "" })} confirmLabel={t("common.delete")}
        message={t("rc.deleteMsg")} onConfirm={remove} onCancel={() => setConfirm(false)} />
    </>
  );
}
