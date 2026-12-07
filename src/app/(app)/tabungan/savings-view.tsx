"use client";
import { useCallback, useEffect, useState } from "react";
import { Archive, PiggyBank, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconBadge } from "@/components/category-icon";
import { AccountSelect, AmountField, Segmented, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { daysUntil } from "@/lib/recurring";
import { cn, friendlyError, newClientRef } from "@/lib/utils";

interface Goal {
  id: string; name: string; target_amount: number; target_date: string | null; account_id: string | null; account_name: string | null;
  icon: string; color: string; is_archived: boolean; saved_amount: number; progress_pct: number;
}
interface Move { id: string; kind: "deposit" | "withdraw"; amount: number; occurred_at: string; note: string | null }
const COLORS = ["#059669", "#0ea5e9", "#6366f1", "#8b5cf6", "#ec4899", "#f97316", "#eab308", "#64748b"];

/** Kebutuhan setoran per bulan agar target tercapai pada tanggalnya. */
export function monthlyNeeded(remaining: number, targetDate: string | null): { perMonth: number; months: number } | null {
  if (!targetDate || remaining <= 0) return null;
  const days = daysUntil(targetDate);
  if (days <= 0) return null;
  const months = Math.max(1, Math.round(days / 30.4));
  return { perMonth: Math.ceil(remaining / months), months };
}

export function SavingsView() {
  const t = useT();
  const { accounts } = useRef2(false);
  const [archived, setArchived] = useState(false);
  const [rows, setRows] = useState<Goal[] | null>(null);
  const [editing, setEditing] = useState<Partial<Goal> | null>(null);
  const [open, setOpen] = useState<Goal | null>(null);

  const load = useCallback(async () => {
    try { setRows((await api<{ rows: Goal[] }>("/api/savings", { query: { archived: archived ? 1 : 0 } })).rows); } catch (e) { toast.error(friendlyError(e)); }
  }, [archived]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useDataChanged(load);

  const totalSaved = (rows ?? []).reduce((s, g) => s + Number(g.saved_amount), 0);
  const totalTarget = (rows ?? []).reduce((s, g) => s + Number(g.target_amount), 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("sv.title")}</h1>
        <Button onClick={() => setEditing({ color: COLORS[0] })}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>
      <Segmented items={[{ key: "active", label: t("bl.tabActive") }, { key: "archived", label: t("sv.tabArchived") }]} value={archived ? "archived" : "active"} onChange={(v) => setArchived(v === "archived")} />

      {!archived && rows && rows.length > 0 && (
        <section data-testid="sv-summary" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
          <p className="text-sm text-slate-500">{t("sv.collected")}</p>
          <p className="tabular mt-1 text-2xl font-bold">{formatRupiah(totalSaved)}</p>
          <p className="mt-1 text-xs text-slate-500">{t("sv.collectedNote", { amt: formatRupiah(totalTarget) })}</p>
        </section>
      )}

      {rows === null ? <Skeleton className="h-40" /> : rows.length === 0 ? (
        <Card><EmptyState icon={<PiggyBank className="h-6 w-6" />} title={archived ? t("sv.emptyArchived") : t("sv.empty")}
          description={archived ? undefined : t("sv.emptyDesc")} action={archived ? undefined : <Button onClick={() => setEditing({ color: COLORS[0] })}>{t("sv.create")}</Button>} /></Card>
      ) : (
        <ul data-testid="sv-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
          {rows.map((g) => {
            const remaining = Number(g.target_amount) - Number(g.saved_amount);
            const need = monthlyNeeded(remaining, g.target_date);
            const done = remaining <= 0;
            return (
              <li key={g.id}>
                <button onClick={() => setOpen(g)} className="w-full py-4 text-left">
                  <div className="flex items-center gap-3">
                    <IconBadge icon={g.icon} color={g.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{g.name}</p>
                      <p className="truncate text-xs text-slate-500">{done ? t("sv.reached") : g.target_date ? t("sv.targetOn", { date: formatDate(g.target_date) }) : t("sv.noDeadline")}{g.account_name ? ` · ${g.account_name}` : ""}</p>
                    </div>
                    <p className="tabular text-sm font-bold">{Math.round(Number(g.progress_pct))}%</p>
                  </div>
                  <div role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(Number(g.progress_pct)))} className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full" style={{ width: `${Math.min(100, Number(g.progress_pct))}%`, backgroundColor: g.color }} /></div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-xs text-slate-500">
                    <span className="tabular">{formatRupiah(g.saved_amount)} / {formatRupiah(g.target_amount)}</span>
                    {need && <span>{t("sv.need", { amt: formatRupiah(need.perMonth), n: need.months })}</span>}
                    {!done && g.target_date && daysUntil(g.target_date) < 0 && <span className="font-semibold text-red-600">{t("sv.overdue")}</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <GoalForm value={editing} accounts={accounts} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <GoalDetail goal={open} onClose={() => setOpen(null)} onChanged={load} onEdit={(g) => { setOpen(null); setEditing(g); }} />
    </div>
  );
}

function GoalForm({ value, accounts, onClose, onSaved }: { value: Partial<Goal> | null; accounts: ReturnType<typeof useRef2>["accounts"]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [f, setF] = useState<Partial<Goal>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) setF(value); }, [value]);

  async function save() {
    if (!value) return;
    if (!f.name?.trim()) return toast.error(t("sv.nameReq"));
    if (!f.target_amount || f.target_amount <= 0) return toast.error(t("sv.amountReq"));
    const body = { name: f.name.trim(), target_amount: Number(f.target_amount), target_date: f.target_date || null, account_id: f.account_id || null, color: f.color ?? COLORS[0] };
    setSaving(true);
    try {
      if (value.id) await api(`/api/savings/${value.id}`, { method: "PATCH", body });
      else await api("/api/savings", { body });
    } catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false);
    toast.success(t("sv.saved"));
    emitDataChanged(); onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("sv.formEdit") : t("sv.formNew")}>
      <div className="space-y-4">
        <Field label={t("sv.name")} htmlFor="sg-name"><Input id="sg-name" maxLength={80} placeholder={t("sv.namePh")} value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <AmountField id="sg-target" label={t("sv.targetAmount")} value={Number(f.target_amount ?? 0)} onChange={(n) => setF({ ...f, target_amount: n })} />
        <Field label={t("sv.deadlineOpt")} htmlFor="sg-date"><Input id="sg-date" type="date" min={toDateInput(new Date())} value={f.target_date ?? ""} onChange={(e) => setF({ ...f, target_date: e.target.value || null })} /></Field>
        <AccountSelect id="sg-acc" label={t("sv.accountOpt")} accounts={accounts} value={f.account_id ?? ""} onChange={(v) => setF({ ...f, account_id: v || null })} noneLabel={t("sv.accountNone")}
          hint={t("sv.accountHint")} />
        <div>
          <p className="mb-2 text-sm font-medium">{t("common.color")}</p>
          <div className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" aria-label={t("common.colorAria", { c })} onClick={() => setF({ ...f, color: c })} className={cn("h-8 w-8 rounded-full border-2", f.color === c ? "border-slate-900 dark:border-white" : "border-transparent")} style={{ backgroundColor: c }} />)}</div>
        </div>
        <Button className="w-full" onClick={save} loading={saving}>{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

function GoalDetail({ goal, onClose, onChanged, onEdit }: { goal: Goal | null; onClose: () => void; onChanged: () => void; onEdit: (g: Goal) => void }) {
  const t = useT();
  const [data, setData] = useState<{ goal: Goal; moves: Move[] } | null>(null);
  const [kind, setKind] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "archive" | null>(null);
  const [ref, setRef] = useState(newClientRef());
  const id = goal?.id;

  const load = useCallback(async () => {
    if (!id) return;
    try { setData(await api(`/api/savings/${id}`)); } catch (e) { toast.error(friendlyError(e)); }
  }, [id]);
  useEffect(() => { setData(null); setAmount(0); setKind("deposit"); setRef(newClientRef()); load(); }, [load]);

  const g = data?.goal ?? goal;
  if (!g) return <Modal open={false} onClose={onClose} title="" children={null} />;
  const remaining = Number(g.target_amount) - Number(g.saved_amount);

  async function move() {
    if (!g) return;
    if (amount <= 0) return toast.error(t("sv.amountPos"));
    setSaving(true);
    try { await api(`/api/savings/${g.id}/moves`, { body: { kind, amount, client_ref: ref } }); }
    catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false); setAmount(0); setRef(newClientRef());
    toast.success(kind === "deposit" ? t("sv.depositDone") : t("sv.withdrawDone"));
    emitDataChanged(); onChanged(); load();
  }

  async function undo(m: Move) {
    try { await api(`/api/savings-movements/${m.id}`, { method: "DELETE" }); toast.success(t("sv.undone")); emitDataChanged(); onChanged(); load(); }
    catch (e) { toast.error(friendlyError(e)); }
  }

  async function doConfirm() {
    if (!g || !confirm) return;
    try {
      if (confirm === "delete") await api(`/api/savings/${g.id}`, { method: "DELETE" });
      else await api(`/api/savings/${g.id}`, { method: "PATCH", body: { is_archived: !g.is_archived } });
    } catch (e) { return toast.error(friendlyError(e)); }
    toast.success(confirm === "delete" ? t("sv.deleted") : g.is_archived ? t("sv.reactivated") : t("sv.archivedDone"));
    setConfirm(null); emitDataChanged(); onChanged(); onClose();
  }

  return (
    <>
      <Modal open={!!goal} onClose={onClose} title={g.name}>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[[t("sv.collectedShort"), g.saved_amount], [t("sv.target"), g.target_amount], [remaining > 0 ? t("sv.short") : t("sv.over"), Math.abs(remaining)]].map(([l, v]) => (
              <div key={String(l)} className="min-w-0 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60"><p className="text-[11px] text-slate-500">{l}</p><p className="tabular truncate text-sm font-semibold">{formatRupiah(Number(v))}</p></div>
            ))}
          </div>
          {!g.is_archived && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <Segmented items={[{ key: "deposit", label: t("sv.deposit") }, { key: "withdraw", label: t("sv.withdraw") }]} value={kind} onChange={setKind} />
              <AmountField id="mv-amount" label={t("common.amount")} value={amount} onChange={setAmount} />
              <Button className="w-full" onClick={move} loading={saving}>{kind === "deposit" ? t("sv.saveDeposit") : t("sv.saveWithdraw")}</Button>
              <p className="text-xs text-slate-500">{t("sv.marker")}</p>
            </div>
          )}
          <div>
            <h3 className="mb-1.5 text-sm font-semibold">{t("sv.history")}</h3>
            {!data ? <Skeleton className="h-12" /> : data.moves.length === 0 ? <p className="text-sm text-slate-500">{t("sv.noMoves")}</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.moves.map((m) => (
                  <li key={m.id} className="flex items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className={cn("tabular text-sm font-semibold", m.kind === "deposit" ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>{m.kind === "deposit" ? "+" : "−"}{formatRupiah(m.amount)}</p>
                      <p className="truncate text-xs text-slate-500">{m.kind === "deposit" ? t("sv.depositLabel") : t("sv.withdrawLabel")} · {formatDateTime(m.occurred_at)}</p>
                    </div>
                    <button onClick={() => undo(m)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40" aria-label={t("sv.undo")}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => onEdit(g)}>{t("sv.edit")}</Button>
            <Button variant="secondary" onClick={() => setConfirm("archive")}><Archive className="h-4 w-4" /> {g.is_archived ? t("sv.activate") : t("sv.archive")}</Button>
          </div>
          <Button variant="secondary" className="w-full text-red-600" onClick={() => setConfirm("delete")}><Trash2 className="h-4 w-4" /> {t("sv.delete")}</Button>
        </div>
      </Modal>
      <ConfirmDialog open={confirm !== null} danger={confirm === "delete"} title={confirm === "delete" ? t("rc.deleteConfirm", { name: g.name }) : g.is_archived ? t("sv.reactivateTitle") : t("sv.archiveTitle")}
        confirmLabel={confirm === "delete" ? t("common.delete") : t("sv.yes")} message={confirm === "delete" ? t("sv.deleteMsg") : t("sv.archiveMsg")}
        onConfirm={doConfirm} onCancel={() => setConfirm(null)} />
    </>
  );
}
