"use client";
import { useEffect, useMemo, useState } from "react";
import { Plus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { AccountSelect, AmountField, useRef2 } from "@/components/forms";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { checkSplit, splitEqually } from "@/lib/split-bill";
import { useT } from "@/i18n/provider";
import { friendlyError, newClientRef } from "@/lib/utils";

interface Row { name: string; amount: number }

/** Bagi tagihan: bagian Anda jadi pengeluaran, bagian tiap teman jadi piutang. Dikonfirmasi pengguna sebelum disimpan. */
export function SplitBillModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { accounts, categories } = useRef2(false);
  const expenseCats = useMemo(() => categories.filter((c) => c.kind === "expense"), [categories]);
  const [desc, setDesc] = useState("");
  const [total, setTotal] = useState(0);
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(toDateInput(new Date()));
  const [rows, setRows] = useState<Row[]>([{ name: "", amount: 0 }]);
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  useEffect(() => { if (open) { setDesc(""); setTotal(0); setRows([{ name: "", amount: 0 }]); setDate(toDateInput(new Date())); setRef(newClientRef()); } }, [open]);
  useEffect(() => { if (accounts[0]) setAccount((cur) => cur || accounts[0].id); }, [accounts]);
  useEffect(() => { if (expenseCats[0]) setCategory((cur) => cur || expenseCats[0].id); }, [expenseCats]);

  const others = rows.reduce((s, r) => s + r.amount, 0);
  const mine = Math.round((total - others) * 100) / 100;
  const check = checkSplit(total, mine, rows);
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  function equal() {
    if (total <= 0) return toast.error(t("sb.totalFirst"));
    const { each } = splitEqually(total, rows.length + 1);
    setRows((rs) => rs.map((r) => ({ ...r, amount: each })));
  }

  async function save() {
    if (!desc.trim()) return toast.error(t("sb.descReq"));
    if (!check.ok) return toast.error(t(check.reason === "names" ? "sb.namesReq" : check.reason === "dup" ? "sb.dup" : "sb.sumBad"));
    if (!account || !category) return toast.error(t("sb.pickAccount"));
    setSaving(true);
    // hari ini = sekarang (jangan di masa depan); hari lain = tengah hari
    try {
      await api("/api/split-bills", { body: {
        client_ref: ref, account_id: account, category_id: category, occurred_at: date === toDateInput(new Date()) ? new Date().toISOString() : new Date(`${date}T12:00`).toISOString(), description: desc.trim(),
        total, my_share: mine, participants: rows.map((r) => ({ name: r.name.trim(), amount: r.amount })),
      } });
    } catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false);
    toast.success(t("sb.saved"));
    emitDataChanged(); onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} title={t("sb.title")}>
      <div className="space-y-4" data-testid="split-bill">
        <p className="text-xs text-slate-500">{t("sb.note")}</p>
        <Field label={t("sb.desc")} htmlFor="sb-desc"><Input id="sb-desc" maxLength={150} placeholder={t("sb.descPh")} value={desc} onChange={(e) => setDesc(e.target.value)} autoFocus /></Field>
        <AmountField id="sb-total" label={t("sb.total")} value={total} onChange={setTotal} />
        <div className="grid grid-cols-2 gap-3">
          <AccountSelect id="sb-acc" label={t("sb.paidFrom")} accounts={accounts} value={account} onChange={setAccount} />
          <Field label={t("common.category")} htmlFor="sb-cat">
            <Select id="sb-cat" value={category} onChange={(e) => setCategory(e.target.value)}>{expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
        </div>
        <Field label={t("common.date")} htmlFor="sb-date"><Input id="sb-date" type="date" max={toDateInput(new Date())} value={date} onChange={(e) => setDate(e.target.value)} /></Field>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <p className="flex-1 text-sm font-semibold">{t("sb.friends")}</p>
            <Button type="button" variant="secondary" onClick={equal} data-testid="sb-equal"><Users className="h-4 w-4" /> {t("sb.equal")}</Button>
          </div>
          <ul className="space-y-2">
            {rows.map((r, i) => (
              <li key={i} className="flex items-center gap-2">
                <Input aria-label={t("sb.friendName")} placeholder={t("sb.friendName")} maxLength={80} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} data-testid="sb-name" />
                <Input aria-label={t("common.amount")} inputMode="numeric" className="w-32 tabular" value={r.amount ? String(r.amount) : ""} onChange={(e) => setRow(i, { amount: Number(e.target.value.replace(/\D/g, "")) || 0 })} data-testid="sb-amount" />
                {rows.length > 1 && <button type="button" aria-label={t("sb.removeFriend")} className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}><X className="h-4 w-4" /></button>}
              </li>
            ))}
          </ul>
          {rows.length < 30 && <Button type="button" variant="secondary" className="mt-2" onClick={() => setRows((rs) => [...rs, { name: "", amount: 0 }])} data-testid="sb-add"><Plus className="h-4 w-4" /> {t("sb.addFriend")}</Button>}
        </div>

        <div className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700" data-testid="sb-summary">
          <p className="flex justify-between"><span>{t("sb.myShare")}</span><span className="tabular font-semibold">{formatRupiah(Math.max(mine, 0))}</span></p>
          <p className="mt-1 flex justify-between text-slate-500"><span>{t("sb.owedToMe")}</span><span className="tabular">{formatRupiah(others)}</span></p>
          {mine < 0 && <p className="mt-2 text-xs font-semibold text-expense dark:text-expense-dark">{t("sb.sumBad")}</p>}
          <p className="mt-2 text-xs text-slate-500">{t("sb.explain")}</p>
        </div>
        <Button className="w-full" onClick={save} loading={saving} disabled={!check.ok} data-testid="sb-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
