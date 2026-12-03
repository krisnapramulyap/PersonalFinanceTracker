"use client";
import { useEffect, useState } from "react";
import { Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { sendQueued, useSync } from "@/components/sync-provider";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { DRAFT_KIND_LABEL, draftToQueued, validateDraft, type Draft } from "@/lib/drafts";
import { emitDataChanged } from "@/lib/events";
import { formatAmountInput, formatRupiah, parseAmount } from "@/lib/format";
import type { DraftKind } from "@/lib/nlp/parse";
import { useT } from "@/i18n/provider";
import { uploadAttachment } from "@/lib/api";
import type { AccountBalance, Category } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const isNetwork = (e: unknown) => /fetch|network|load failed/i.test((e as Error)?.message ?? "");

export function ReviewModal({ open, initial, accounts, categories, photo, heading, onClose }: {
  open: boolean; initial: Draft[]; accounts: AccountBalance[]; categories: Category[]; photo?: Blob | null; heading?: string; onClose: () => void;
}) {
  const t = useT();
  const { online, queue } = useSync();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setDrafts(initial); }, [open, initial]);

  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...p, error: undefined } : d)));

  async function attachPhoto(d: Draft) {
    if (!photo || d.kind.startsWith("debt_")) return;
    try {
      await uploadAttachment(photo, { ref: d.key, kind: d.kind === "transfer" ? "transfer" : "transaction", name: "struk.jpg" });
    } catch {
      toast.error(t("rv.photoFail"));
    }
  }

  async function saveAll() {
    setSaving(true);
    let saved = 0, queued = 0;
    const remaining: Draft[] = [];
    for (const d of drafts) {
      const problem = validateDraft(d, t);
      if (problem) { remaining.push({ ...d, error: problem }); continue; }
      const item = draftToQueued(d);
      try {
        if (!online) throw new TypeError("Failed to fetch");
        await sendQueued(item);
        saved++;
        if (d.source === "ocr") await attachPhoto(d).catch(() => {});
      } catch (e) {
        if (isNetwork(e)) { await queue(item); queued++; }
        else remaining.push({ ...d, error: friendlyError(e) });
      }
    }
    setSaving(false);
    setDrafts(remaining);
    if (saved + queued > 0) {
      emitDataChanged();
      toast.success(queued && !saved ? t("rv.queuedN", { n: queued }) : t("rv.savedN", { n: saved + queued }));
    }
    if (remaining.length) toast.error(t("rv.fixN", { n: remaining.length }));
    else onClose();
  }

  const cats = (kind: DraftKind) => categories.filter((c) => c.kind === (kind === "income" ? "income" : "expense"));

  return (
    <Modal open={open} onClose={onClose} title={heading ?? t("rv.title")} wide>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">{t("rv.intro")}</p>

        {drafts.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{t("rv.none")}</p>}

        {drafts.map((d, idx) => (
          <section key={d.key} className={cn("space-y-3 rounded-2xl border p-3.5", d.error ? "border-red-300 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20" : "border-slate-200 dark:border-slate-700")}>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold dark:bg-slate-800">{idx + 1}</span>
              <Select aria-label={t("rv.kindAria")} value={d.kind} className="flex-1"
                onChange={(e) => patch(d.key, { kind: e.target.value as DraftKind, categoryId: "" })}>
                {(Object.keys(DRAFT_KIND_LABEL) as DraftKind[]).map((k) => <option key={k} value={k}>{t(DRAFT_KIND_LABEL[k])}</option>)}
              </Select>
              <button onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))} className="rounded-lg p-2.5 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40" aria-label={t("rv.discard")}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {d.error && <p className="flex items-start gap-1.5 text-sm text-red-600 dark:text-red-400"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {d.error}</p>}

            <Field label={t("rv.amountRp")}>
              <Input inputMode="numeric" value={formatAmountInput(d.amount)} onChange={(e) => patch(d.key, { amount: parseAmount(e.target.value) })} placeholder="0" className="text-lg font-semibold" />
            </Field>

            {d.kind.startsWith("debt_") && (
              <Field label={d.kind === "debt_payable" || d.kind === "debt_collect" ? t("rv.personRole") : t("rv.person")}>
                <Input value={d.person} maxLength={80} onChange={(e) => patch(d.key, { person: e.target.value })} placeholder={t("rv.personPh")} />
              </Field>
            )}

            {(d.kind === "expense" || d.kind === "income") && (
              <Field label={t("common.category")}>
                <Select value={d.categoryId} onChange={(e) => patch(d.key, { categoryId: e.target.value })}>
                  <option value="">{t("rv.pickCategory")}</option>
                  {cats(d.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            )}

            <div className={cn("grid gap-3", d.kind === "transfer" ? "sm:grid-cols-2" : "")}>
              <Field label={d.kind === "transfer" ? t("rv.fromAcc") : d.kind === "income" || d.kind === "debt_payable" || d.kind === "debt_collect" ? t("rv.intoAcc") : t("rv.fromAcc")}>
                <Select value={d.accountId} onChange={(e) => patch(d.key, { accountId: e.target.value })}>
                  <option value="">{t("rv.pickAccount")}</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </Field>
              {d.kind === "transfer" && (
                <Field label={t("rv.toAcc")}>
                  <Select value={d.toAccountId} onChange={(e) => patch(d.key, { toAccountId: e.target.value })}>
                    <option value="">{t("rv.pickAccount")}</option>
                    {accounts.filter((a) => a.id !== d.accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
              )}
            </div>

            <Field label={t("te.desc")}>
              <Input value={d.description} maxLength={200} onChange={(e) => patch(d.key, { description: e.target.value })} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label={t("common.date")}><Input type="date" value={d.date} onChange={(e) => patch(d.key, { date: e.target.value })} /></Field>
              <Field label={t("rv.time")}><Input type="time" value={d.time} onChange={(e) => patch(d.key, { time: e.target.value })} /></Field>
            </div>

            {d.items && d.items.length > 0 && (
              <details className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                <summary className="cursor-pointer font-medium">{t("rv.itemsRead", { n: d.items.length })}</summary>
                <ul className="mt-2 space-y-1">
                  {d.items.map((it, i) => (
                    <li key={i} className="flex justify-between gap-3"><span className="min-w-0 truncate">{it.qty}× {it.name}</span><span className="tabular shrink-0">{formatRupiah(it.price * it.qty)}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        ))}

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
          <Button onClick={saveAll} loading={saving} disabled={drafts.length === 0}>{drafts.length > 1 ? t("rv.saveN", { n: drafts.length }) : t("common.save")}</Button>
        </div>
      </div>
    </Modal>
  );
}
