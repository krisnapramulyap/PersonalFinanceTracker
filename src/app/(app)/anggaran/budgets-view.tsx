"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Plus, Settings2, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconBadge } from "@/components/category-icon";
import { AmountField, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Select, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatMonthLabel, formatRupiah } from "@/lib/format";
import { currentBudgetMonth, deviceTimeZone, projectSpend, toDateInput } from "@/lib/periods";
import { resetPeriodCfg, usePeriodCfg } from "@/lib/period-prefs";
import { cn, friendlyError } from "@/lib/utils";

interface Row { id: string; category_id: string; name: string; icon: string; color: string; amount: number; spent: number; cnt: number; carry?: number; limit?: number }
interface Unbudgeted { category_id: string | null; name: string; icon: string; color: string; spent: number }
interface Period { mode: "month" | "payday"; start: string; end: string; days: number; rollover: boolean }
interface Daily { perDay: number; remaining: number; days: number }
interface Prefs { period_mode: "month" | "payday"; payday_day: number | null; budget_rollover: boolean }
interface Progress { period?: Period; daily?: Daily | null; month: string; total_budget: number; total_spent: number; unbudgeted_spent: number; budgets: Row[]; unbudgeted: Unbudgeted[] }

const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const shift = (m: string, n: number) => { const [y, mo] = m.split("-").map(Number); return ym(new Date(y, mo - 1 + n, 1)); };

function tone(pct: number) {
  return pct >= 100 ? { bar: "bg-red-500", text: "text-red-600 dark:text-red-400", label: "bg.over" as MsgKey }
    : pct >= 80 ? { bar: "bg-orange-500", text: "text-orange-600 dark:text-orange-400", label: "bg.near" as MsgKey }
    : { bar: "bg-brand-500", text: "text-slate-500", label: "bg.safe" as MsgKey };
}

export function BudgetsView() {
  const t = useT();
  const { categories } = useRef2(false);
  const pcfg = usePeriodCfg();
  const current = pcfg ? currentBudgetMonth(pcfg) : null;
  /** null = ikuti periode yang sedang berjalan. */
  const [picked, setMonth] = useState<string | null>(null);
  const month = picked ?? current ?? ym(new Date());
  const request = useRef(0);
  const [data, setData] = useState<Progress | null>(null);
  const [editing, setEditing] = useState<{ id?: string; category_id: string; amount: number } | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  const load = useCallback(async () => {
    if (!current) return; // tunggu mode periode agar bulan yang dimuat benar
    const id = ++request.current;
    try {
      const next = await api<Progress>("/api/budgets", { query: { month, tz: deviceTimeZone() } });
      if (id === request.current) setData(next);
    } catch (e) { toast.error(friendlyError(e)); }
  }, [month, current]);
  useEffect(() => { setData(null); load(); }, [load]);
  useDataChanged(load);

  async function savePrefs() {
    if (!prefs) return;
    if (prefs.period_mode === "payday" && !(prefs.payday_day && prefs.payday_day >= 1 && prefs.payday_day <= 31)) return toast.error(t("bg.paydayDay"));
    setBusy(true);
    try { await api("/api/budgets/period", { method: "PUT", body: prefs }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setPrefs(null); setMonth(null); resetPeriodCfg();
    toast.success(t("bg.periodSaved"));
    emitDataChanged();
  }

  const totalPct = data && data.total_budget > 0 ? (data.total_spent / data.total_budget) * 100 : 0;
  const projected = data?.period ? projectSpend(data.total_spent, toDateInput(new Date()), data.period) : null;
  const budgeted = new Set((data?.budgets ?? []).map((b) => b.category_id));
  const available = categories.filter((c) => c.kind === "expense" && !budgeted.has(c.id));

  async function copyPrev() {
    try {
      const r = await api<{ copied: number }>("/api/budgets/copy", { body: { from: shift(month, -1), to: month } });
      toast[r.copied ? "success" : "info"](r.copied ? t("bg.copied", { n: r.copied }) : t("bg.copyNone"));
      load();
    } catch (e) { toast.error(friendlyError(e)); }
  }

  async function save() {
    if (!editing) return;
    if (!editing.category_id) return toast.error(t("bg.pickCategory"));
    if (editing.amount <= 0) return toast.error(t("bg.amountPos"));
    setBusy(true);
    try { await api("/api/budgets", { body: { category_id: editing.category_id, month, amount: editing.amount } }); }
    catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setEditing(null);
    toast.success(t("bg.saved"));
    emitDataChanged(); load();
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try { await api(`/api/budgets/${deleting.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setDeleting(null);
    toast.success(t("bg.deleted"));
    emitDataChanged(); load();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("bg.title")}</h1>
        <Button variant="secondary" aria-label={t("bg.periodSettings")} onClick={async () => { try { setPrefs(await api<Prefs>("/api/budgets/period")); } catch (e) { toast.error(friendlyError(e)); } }}><Settings2 className="h-4 w-4" /></Button>
        <Button onClick={() => setEditing({ category_id: available[0]?.id ?? "", amount: 0 })} disabled={available.length === 0}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        <button onClick={() => setMonth(shift(month, -1))} className="rounded-lg p-2 hover:bg-white dark:hover:bg-slate-700" aria-label={t("bg.prev")}><ChevronLeft className="h-5 w-5" /></button>
        <div className="text-center">
          <p className="text-sm font-semibold">{formatMonthLabel(month)}</p>
          {data?.period && data.period.mode === "payday" && <p data-testid="bg-range" className="text-xs text-slate-500">{t("bg.range", { from: data.period.start, to: data.period.end })}</p>}
        </div>
        <button onClick={() => setMonth(shift(month, 1))} className="rounded-lg p-2 hover:bg-white dark:hover:bg-slate-700" aria-label={t("bg.next")}><ChevronRight className="h-5 w-5" /></button>
      </div>

      {!data ? <Skeleton className="h-64" /> : (
        <>
          {data.budgets.length > 0 && (
            <section data-testid="bg-summary" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="text-sm text-slate-500">{t("bg.usedOf")}</p>
                  <p className="tabular mt-1 text-2xl font-bold">{formatRupiah(data.total_spent)}</p>
                </div>
                <p className="tabular text-right text-sm text-slate-500">{t("bg.ofTotal", { amt: formatRupiah(data.total_budget) })}<br />
                  <span className={cn("font-semibold", data.total_budget - data.total_spent < 0 && "text-red-600")}>
                    {data.total_budget - data.total_spent >= 0 ? t("bg.left", { amt: formatRupiah(data.total_budget - data.total_spent) }) : t("bg.exceeded", { amt: formatRupiah(data.total_spent - data.total_budget) })}
                  </span></p>
              </div>
              <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(totalPct))} className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={cn("h-full rounded-full", tone(totalPct).bar)} style={{ width: `${Math.min(100, totalPct)}%` }} /></div>
              {projected !== null && <p className="mt-2 text-xs text-slate-500">{t(data.period?.mode === "payday" ? "bg.projectedPeriod" : "bg.projected", { amt: formatRupiah(Math.round(projected)) })}{projected > data.total_budget ? t("bg.projectedOver") : ""}</p>}
              {data.daily && <p data-testid="bg-daily" className="mt-2 text-sm font-medium">{t("bg.daily", { amt: formatRupiah(data.daily.perDay), days: data.daily.days })} <span className="block text-xs font-normal text-slate-500">{t("bg.dailyHint")}</span></p>}
              <p className="mt-1 text-xs text-slate-500">{t("bg.onlyExpense")}</p>
            </section>
          )}

          {data.budgets.length === 0 ? (
            <Card><EmptyState icon={<Target className="h-6 w-6" />} title={t("bg.empty")} description={t("bg.emptyDesc")}
              action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={() => setEditing({ category_id: available[0]?.id ?? "", amount: 0 })}>{t("bg.create")}</Button><Button variant="secondary" onClick={copyPrev}><Copy className="h-4 w-4" /> {t("bg.copyPrev")}</Button></div>} /></Card>
          ) : (
            <ul data-testid="bg-list" className="divide-y divide-slate-100 border-b border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
              {data.budgets.map((b) => {
                const lim = Number(b.limit ?? b.amount);
                const pct = (Number(b.spent) / lim) * 100;
                const tn = tone(pct);
                return (
                  <li key={b.id} className="py-4">
                    <button className="flex w-full items-center gap-3 text-left" onClick={() => setEditing({ id: b.id, category_id: b.category_id, amount: Number(b.amount) })}>
                      <IconBadge icon={b.icon} color={b.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{b.name}</p>
                        <p className={cn("text-xs", tn.text)}>{Math.round(pct)}% · {t(tn.label)}</p>
                      </div>
                      <div className="text-right">
                        <p className="tabular text-sm font-semibold">{formatRupiah(b.spent)}</p>
                        <p className="tabular text-xs text-slate-500">{t("bg.ofTotal", { amt: formatRupiah(lim) })}</p>
                        {Number(b.carry) > 0 && <p className="tabular text-xs text-slate-500">{t("bg.carryNote", { amt: formatRupiah(Number(b.carry)) })}</p>}
                      </div>
                    </button>
                    <div role="progressbar" aria-label={b.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={cn("h-full rounded-full", tn.bar)} style={{ width: `${Math.min(100, pct)}%` }} /></div>
                    <p className="mt-1.5 text-xs text-slate-500">{lim - Number(b.spent) >= 0 ? t("bg.left", { amt: formatRupiah(lim - Number(b.spent)) }) : t("bg.exceededBy", { amt: formatRupiah(Number(b.spent) - lim) })}</p>
                  </li>
                );
              })}
            </ul>
          )}

          {data.unbudgeted.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("bg.unbudgeted", { amt: formatRupiah(data.unbudgeted_spent) })}</h2>
              <div>
                <ul className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
                  {data.unbudgeted.map((u) => (
                    <li key={u.category_id ?? "none"} className="flex items-center gap-3 py-3">
                      <IconBadge icon={u.icon} color={u.color} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm">{u.name}</span>
                      <span className="tabular text-sm font-medium">{formatRupiah(u.spent)}</span>
                      {u.category_id && <button className="text-xs font-semibold text-brand-700 dark:text-brand-400" onClick={() => setEditing({ category_id: u.category_id!, amount: 0 })}>{t("bg.set")}</button>}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
          {data.budgets.length > 0 && <Button variant="secondary" className="w-full" onClick={copyPrev}><Copy className="h-4 w-4" /> {t("bg.copyCats")}</Button>}
        </>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("bg.formEdit") : t("bg.formNew")}>
        {editing && (
          <div className="space-y-4">
            <Field label={t("common.category")} htmlFor="bg-cat">
              <Select id="bg-cat" value={editing.category_id} disabled={!!editing.id} onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}>
                {!editing.id && !editing.category_id && <option value="">{t("bg.pickCat")}</option>}
                {(editing.id ? categories.filter((c) => c.id === editing.category_id) : available).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <AmountField id="bg-amount" label={t("bg.limit", { month: formatMonthLabel(month) })} value={editing.amount} onChange={(n) => setEditing({ ...editing, amount: n })} autoFocus />
            <Button className="w-full" onClick={save} loading={busy}>{t("common.save")}</Button>
            {editing.id && (
              <Button variant="secondary" className="w-full text-red-600" onClick={() => { const r = data?.budgets.find((b) => b.id === editing.id); setEditing(null); if (r) setDeleting(r); }}>
                <Trash2 className="h-4 w-4" /> {t("bg.delete")}
              </Button>
            )}
          </div>
        )}
      </Modal>
      <Modal open={!!prefs} onClose={() => setPrefs(null)} title={t("bg.periodSettings")}>
        {prefs && (
          <div className="space-y-4">
            <Field label={t("bg.periodMode")} htmlFor="bg-pmode">
              <Select id="bg-pmode" value={prefs.period_mode} onChange={(e) => setPrefs({ ...prefs, period_mode: e.target.value as Prefs["period_mode"], payday_day: e.target.value === "payday" ? prefs.payday_day ?? 25 : null })}>
                <option value="month">{t("bg.periodMonth")}</option>
                <option value="payday">{t("bg.periodPayday")}</option>
              </Select>
            </Field>
            {prefs.period_mode === "payday" && (
              <Field label={t("bg.paydayDay")} htmlFor="bg-payday" hint={t("bg.paydayHint")}>
                <Input id="bg-payday" type="number" min={1} max={31} inputMode="numeric" value={prefs.payday_day ?? ""} onChange={(e) => setPrefs({ ...prefs, payday_day: e.target.value ? Number(e.target.value) : null })} />
              </Field>
            )}
            <label className="flex items-start gap-3 text-sm">
              <input id="bg-rollover" type="checkbox" className="mt-1 h-4 w-4" checked={prefs.budget_rollover} onChange={(e) => setPrefs({ ...prefs, budget_rollover: e.target.checked })} />
              <span><span className="font-medium">{t("bg.rollover")}</span><span className="block text-xs text-slate-500">{t("bg.rolloverHint")}</span></span>
            </label>
            <Button className="w-full" onClick={savePrefs} loading={busy}>{t("common.save")}</Button>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!deleting} danger loading={busy} title={t("bg.deleteTitle", { name: deleting?.name ?? "" })} confirmLabel={t("common.delete")}
        message={t("bg.deleteMsg")} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
}
