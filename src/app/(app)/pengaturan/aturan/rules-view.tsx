"use client";
import { useCallback, useEffect, useState } from "react";
import { ListChecks, Plus } from "lucide-react";
import { toast } from "sonner";
import { AmountField, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Select, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import type { Rule, Suggestion } from "@/lib/rules";
import { cn, friendlyError } from "@/lib/utils";

export function RulesView() {
  const t = useT();
  const { accounts, categories } = useRef2();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [editing, setEditing] = useState<Partial<Rule> | null>(null);
  const [deleting, setDeleting] = useState<Rule | null>(null);
  const load = useCallback(() => { api<{ rules: Rule[] }>("/api/rules").then((d) => setRules(d.rules)).catch((e) => { toast.error(friendlyError(e)); setRules([]); }); }, []);
  useEffect(() => { load(); }, [load]);

  async function remove() {
    if (!deleting) return;
    try { await api(`/api/rules/${deleting.id}`, { method: "DELETE" }); toast.success(t("rl.deleted")); load(); } catch (e) { toast.error(friendlyError(e)); }
    setDeleting(null);
  }
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name;
  const accName = (id: string | null) => accounts.find((a) => a.id === id)?.name;
  const summary = (r: Rule) => [
    r.match_text && `"${r.match_text}"`, r.match_kind && t(r.match_kind === "income" ? "rl.income" : "rl.expense"),
    r.min_amount != null && `≥ ${formatRupiah(r.min_amount)}`, r.max_amount != null && `≤ ${formatRupiah(r.max_amount)}`,
  ].filter(Boolean).join(" · ") + " → " + [catName(r.set_category_id), accName(r.set_account_id), r.set_note && `“${r.set_note}”`].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("rl.title")}</h1>
        <Button onClick={() => setEditing({ priority: 100, is_active: true })} data-testid="rule-add"><Plus className="h-4 w-4" /> {t("rl.add")}</Button>
      </div>
      <p className="text-xs text-slate-500">{t("rl.intro")}</p>
      {rules === null ? <Skeleton className="h-32" /> : rules.length === 0 ? (
        <Card><EmptyState icon={<ListChecks className="h-6 w-6" />} title={t("rl.empty")} description={t("rl.emptyDesc")} /></Card>
      ) : (
        <ul data-testid="rule-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
          {rules.map((r) => (
            <li key={r.id} className={cn("flex items-start gap-3 py-3", !r.is_active && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.name} <span className="text-xs font-normal text-slate-500">#{r.priority}</span></p>
                <p className="text-xs text-slate-500">{summary(r)}</p>
              </div>
              <button onClick={() => setEditing(r)} className="rounded-md px-2 py-1 text-xs text-brand-700 hover:bg-slate-50 dark:text-brand-300 dark:hover:bg-slate-800">{t("common.edit")}</button>
              <button onClick={() => setDeleting(r)} className="rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">{t("common.delete")}</button>
            </li>
          ))}
        </ul>
      )}
      <Tester />
      <RuleForm value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <ConfirmDialog open={!!deleting} title={t("rl.delTitle")} message={t("rl.delMsg")} confirmLabel={t("common.delete")} danger onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
}

function Tester() {
  const t = useT();
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState(50000);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [res, setRes] = useState<{ suggestion: Suggestion | null } | null>(null);
  async function run() {
    try { setRes(await api("/api/rules/test", { body: { kind, amount: amount || 1, merchant } })); } catch (e) { toast.error(friendlyError(e)); }
  }
  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold">{t("rl.testTitle")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("rl.testMerchant")} htmlFor="rt-m"><Input id="rt-m" value={merchant} onChange={(e) => setMerchant(e.target.value)} /></Field>
        <Field label={t("rl.kind")} htmlFor="rt-k">
          <Select id="rt-k" value={kind} onChange={(e) => setKind(e.target.value as "expense" | "income")}>
            <option value="expense">{t("rl.expense")}</option><option value="income">{t("rl.income")}</option>
          </Select>
        </Field>
      </div>
      <div className="mt-3"><AmountField id="rt-a" label={t("rl.testAmount")} value={amount} onChange={setAmount} /></div>
      <Button className="mt-3" variant="secondary" onClick={run} data-testid="rule-test">{t("rl.testRun")}</Button>
      {res && <p className="mt-3 text-sm" data-testid="rule-test-result">{res.suggestion ? t("rl.testHit", { names: res.suggestion.rule_names.join(", ") }) : t("rl.testNone")}</p>}
    </Card>
  );
}

function RuleForm({ value, onClose, onSaved }: { value: Partial<Rule> | null; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { accounts, categories } = useRef2();
  const [f, setF] = useState<Partial<Rule>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) setF(value); }, [value]);
  const kindForCats = f.match_kind ?? null;

  async function save() {
    if (!value) return;
    if (!f.name?.trim()) return toast.error(t("rl.nameReq"));
    const body = {
      name: f.name.trim(), priority: Number(f.priority ?? 100), is_active: f.is_active ?? true,
      match_text: f.match_text?.trim() || null, match_kind: f.match_kind || null,
      min_amount: f.min_amount ? Number(f.min_amount) : null, max_amount: f.max_amount ? Number(f.max_amount) : null,
      set_category_id: f.set_category_id || null, set_account_id: f.set_account_id || null, set_note: f.set_note?.trim() || null,
    };
    setSaving(true);
    try {
      if (value.id) await api(`/api/rules/${value.id}`, { method: "PUT", body });
      else await api("/api/rules", { body });
      toast.success(t("rl.saved")); onSaved();
    } catch (e) { toast.error(friendlyError(e)); } finally { setSaving(false); }
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("rl.edit") : t("rl.add")}>
      <div className="space-y-4">
        <Field label={t("rl.name")} htmlFor="rl-name"><Input id="rl-name" maxLength={80} value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <p className="text-xs font-semibold uppercase text-slate-500">{t("rl.when")}</p>
        <Field label={t("rl.text")} htmlFor="rl-text"><Input id="rl-text" maxLength={80} value={f.match_text ?? ""} onChange={(e) => setF({ ...f, match_text: e.target.value })} /></Field>
        <Field label={t("rl.kind")} htmlFor="rl-kind">
          <Select id="rl-kind" value={f.match_kind ?? ""} onChange={(e) => setF({ ...f, match_kind: (e.target.value || null) as Rule["match_kind"] })}>
            <option value="">{t("rl.kindAny")}</option><option value="expense">{t("rl.expense")}</option><option value="income">{t("rl.income")}</option>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <AmountField id="rl-min" label={t("rl.min")} value={Number(f.min_amount ?? 0)} onChange={(n) => setF({ ...f, min_amount: n || null })} />
          <AmountField id="rl-max" label={t("rl.max")} value={Number(f.max_amount ?? 0)} onChange={(n) => setF({ ...f, max_amount: n || null })} />
        </div>
        <p className="text-xs font-semibold uppercase text-slate-500">{t("rl.then")}</p>
        <Field label={t("rl.category")} htmlFor="rl-cat">
          <Select id="rl-cat" value={f.set_category_id ?? ""} onChange={(e) => setF({ ...f, set_category_id: e.target.value || null })}>
            <option value="">{t("rl.none")}</option>
            {categories.filter((c) => !kindForCats || c.kind === kindForCats).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label={t("rl.account")} htmlFor="rl-acc">
          <Select id="rl-acc" value={f.set_account_id ?? ""} onChange={(e) => setF({ ...f, set_account_id: e.target.value || null })}>
            <option value="">{t("rl.none")}</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label={t("rl.note")} htmlFor="rl-note"><Input id="rl-note" maxLength={200} value={f.set_note ?? ""} onChange={(e) => setF({ ...f, set_note: e.target.value })} /></Field>
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label={t("rl.priority")} htmlFor="rl-pri"><Input id="rl-pri" inputMode="numeric" value={String(f.priority ?? 100)} onChange={(e) => setF({ ...f, priority: Number(e.target.value.replace(/\D/g, "")) })} /></Field>
          <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={f.is_active ?? true} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> {t("rl.active")}</label>
        </div>
        <Button className="w-full" onClick={save} loading={saving} data-testid="rule-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
