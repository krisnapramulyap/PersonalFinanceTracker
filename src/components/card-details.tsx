"use client";
import { useCallback, useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { AmountField } from "@/components/forms";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { cardSummary } from "@/lib/card-cycle";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { cn, friendlyError } from "@/lib/utils";

interface Card { credit_limit: number | null; statement_day: number | null; due_day: number | null; annual_fee: number; interest_rate_pct: number | null; status: "active" | "blocked" | "closed"; note: string | null }
const STATUSES = ["active", "blocked", "closed"] as const;
const toDay = (s: string) => { const n = Math.trunc(Number(s)); return s.trim() === "" ? null : n >= 1 && n <= 31 ? n : NaN; };

/** Data kartu kredit (limit, tanggal tagihan/jatuh tempo, iuran, bunga, status) + pemakaian limit. Hanya informasi; tidak mengubah saldo. */
export function CardDetails({ accountId, balance }: { accountId: string; balance: number }) {
  const t = useT();
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try { setCard((await api<{ card: Card | null }>(`/api/accounts/${accountId}/card`)).card); } catch (e) { toast.error(friendlyError(e)); }
  }, [accountId]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  if (card === undefined) return null;
  const sum = card ? cardSummary({ limit: card.credit_limit != null ? Number(card.credit_limit) : null, balance, statementDay: card.statement_day, dueDay: card.due_day }, toDateInput(new Date())) : null;
  const pct = sum?.utilizationPct ?? null;

  return (
    <section data-testid="card-details" className="space-y-3 border-b border-slate-200/70 pb-5 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("card.title")}</h2>
        <Button variant="secondary" onClick={() => setEditing(true)} data-testid="card-edit"><Pencil className="h-4 w-4" /> {card ? t("common.edit") : t("card.setup")}</Button>
      </div>
      {!card ? <p className="text-sm text-slate-500">{t("card.empty")}</p> : (
        <>
          {pct !== null && (
            <div>
              <div className="flex items-baseline justify-between text-sm">
                <span data-testid="card-used">{t("card.used", { amt: formatRupiah(sum!.used) })}</span>
                <span className="tabular text-xs text-slate-500" data-testid="card-available">{t("card.available", { amt: formatRupiah(sum!.available ?? 0) })}</span>
              </div>
              <div role="progressbar" aria-label={t("card.title")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className={cn("h-full rounded-full", pct >= 90 ? "bg-expense dark:bg-expense-dark" : pct >= 70 ? "bg-amber-500" : "bg-brand-600")} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500" data-testid="card-util">{t("card.util", { pct: String(pct), limit: formatRupiah(Number(card.credit_limit)) })}</p>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {sum?.nextStatement && <div><dt className="text-xs text-slate-500">{t("card.nextStatement")}</dt><dd className="font-medium">{formatDate(sum.nextStatement)}</dd></div>}
            {sum?.nextDue && <div><dt className="text-xs text-slate-500">{t("card.nextDue")}</dt><dd className="font-medium" data-testid="card-due">{formatDate(sum.nextDue)}{sum.daysToDue != null ? ` · ${t("card.inDays", { n: sum.daysToDue })}` : ""}</dd></div>}
            <div><dt className="text-xs text-slate-500">{t("card.status")}</dt><dd className="font-medium">{t(`card.st.${card.status}` as MsgKey)}</dd></div>
            {Number(card.annual_fee) > 0 && <div><dt className="text-xs text-slate-500">{t("card.fee")}</dt><dd className="tabular font-medium">{formatRupiah(card.annual_fee)}</dd></div>}
            {card.interest_rate_pct != null && <div><dt className="text-xs text-slate-500">{t("card.interest")}</dt><dd className="tabular font-medium">{Number(card.interest_rate_pct)}%</dd></div>}
          </dl>
        </>
      )}
      <p className="text-xs text-slate-500">{t("card.note")}</p>
      <CardForm open={editing} accountId={accountId} value={card ?? null} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />
    </section>
  );
}

function CardForm({ open, accountId, value, onClose, onSaved }: { open: boolean; accountId: string; value: Card | null; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [limit, setLimit] = useState(0);
  const [stmt, setStmt] = useState("");
  const [due, setDue] = useState("");
  const [fee, setFee] = useState(0);
  const [rate, setRate] = useState("");
  const [status, setStatus] = useState<Card["status"]>("active");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setLimit(Number(value?.credit_limit ?? 0)); setStmt(value?.statement_day ? String(value.statement_day) : ""); setDue(value?.due_day ? String(value.due_day) : "");
    setFee(Number(value?.annual_fee ?? 0)); setRate(value?.interest_rate_pct != null ? String(value.interest_rate_pct) : ""); setStatus(value?.status ?? "active");
  }, [open, value]);

  async function save() {
    const s = toDay(stmt), d = toDay(due);
    if (Number.isNaN(s) || Number.isNaN(d)) return toast.error(t("card.dayInvalid"));
    const r = rate.trim() === "" ? null : Number(rate.replace(",", "."));
    if (r !== null && (!Number.isFinite(r) || r < 0 || r > 100)) return toast.error(t("card.rateInvalid"));
    setSaving(true);
    try {
      await api(`/api/accounts/${accountId}/card`, { method: "PUT", body: { credit_limit: limit > 0 ? limit : null, statement_day: s, due_day: d, annual_fee: fee, interest_rate_pct: r, status } });
    } catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false);
    toast.success(t("card.saved"));
    emitDataChanged(); onSaved();
  }
  return (
    <Modal open={open} onClose={onClose} title={t("card.formTitle")}>
      <div className="space-y-4">
        <AmountField id="cc-limit" label={t("card.limit")} value={limit} onChange={setLimit} hint={t("card.limitHint")} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("card.statementDay")} htmlFor="cc-stmt"><Input id="cc-stmt" inputMode="numeric" placeholder="1–31" value={stmt} onChange={(e) => setStmt(e.target.value)} /></Field>
          <Field label={t("card.dueDay")} htmlFor="cc-due"><Input id="cc-due" inputMode="numeric" placeholder="1–31" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        </div>
        <AmountField id="cc-fee" label={t("card.fee")} value={fee} onChange={setFee} />
        <Field label={t("card.interestF")} htmlFor="cc-rate"><Input id="cc-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
        <Field label={t("card.status")} htmlFor="cc-status">
          <Select id="cc-status" value={status} onChange={(e) => setStatus(e.target.value as Card["status"])}>{STATUSES.map((k) => <option key={k} value={k}>{t(`card.st.${k}` as MsgKey)}</option>)}</Select>
        </Field>
        <Button className="w-full" onClick={save} loading={saving} data-testid="card-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
