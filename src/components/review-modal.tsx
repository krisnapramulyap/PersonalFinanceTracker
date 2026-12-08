"use client";
import { useEffect, useState } from "react";
import { Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { sendQueued, useSync } from "@/components/sync-provider";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { DRAFT_KIND_LABEL, draftToQueued, validateDraft, type Draft } from "@/lib/drafts";
import { emitDataChanged } from "@/lib/events";
import { ZeroKeys } from "@/components/forms";
import { formatAmountInput, formatRupiah, parseAmount } from "@/lib/format";
import type { DraftKind } from "@/lib/nlp/parse";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api, uploadAttachment } from "@/lib/api";
import { draftImpact, findDuplicates, type RecentTx } from "@/lib/draft-impact";
import type { AccountBalance, Category } from "@/lib/types";
import { categoryLabel, sortWithChildren } from "@/lib/category-keys";
import { cn, friendlyError } from "@/lib/utils";

const isNetwork = (e: unknown) => /fetch|network|load failed/i.test((e as Error)?.message ?? "");

export function ReviewModal({ open, initial, accounts, categories, photo, heading, onClose }: {
  open: boolean; initial: Draft[]; accounts: AccountBalance[]; categories: Category[]; photo?: Blob | null; heading?: string; onClose: () => void;
}) {
  const t = useT();
  const { online, queue } = useSync();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);

  const [recent, setRecent] = useState<RecentTx[]>([]);
  const [dupOk, setDupOk] = useState<Record<string, boolean>>({});

  useEffect(() => { if (open) { setDrafts(initial); setDupOk({}); } }, [open, initial]);
  // transaksi terbaru untuk deteksi duplikat; gagal/offline → lewati saja
  useEffect(() => {
    if (!open || !online) return;
    const from = new Date(Date.now() - 4 * 86400000).toISOString();
    api<{ rows: RecentTx[] }>(`/api/transactions?limit=100&from=${encodeURIComponent(from)}`).then((r) => setRecent(r.rows)).catch(() => {});
  }, [open, online]);

  // mengubah sebuah kolom (lewat pilihan chip atau isian manual) otomatis menandainya sudah dikonfirmasi
  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...p, error: undefined, ambiguities: d.ambiguities?.filter((a) => !(a.field in p)) } : d)));
  const pending = drafts.reduce((n, d) => n + (d.ambiguities?.length ?? 0), 0);
  const dupCount = drafts.filter((d) => findDuplicates(d, recent).length > 0 && !dupOk[d.key]).length;

  async function attachPhoto(d: Draft) {
    if (!photo || d.kind.startsWith("debt_")) return;
    try {
      await uploadAttachment(photo, { ref: d.key, kind: d.kind === "transfer" ? "transfer" : "transaction", name: "struk.jpg" });
    } catch {
      toast.error(t("rv.photoFail"));
    }
  }

  async function saveAll() {
    if (pending > 0) return toast.error(t("amb.confirmFirst", { n: pending }));
    if (dupCount > 0) return toast.error(t("dup.confirmFirst", { n: dupCount }));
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

            {d.ambiguities && d.ambiguities.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30" data-testid="ambiguity">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-200"><TriangleAlert className="h-4 w-4" /> {t("amb.title")}</p>
                {d.ambiguities.map((a) => {
                  const ids = a.candidates ?? accounts.filter((x) => a.field === "toAccountId" ? x.id !== d.accountId : a.field === "accountId" ? x.id !== d.toAccountId : true).map((x) => x.id);
                  const options: { label: string; value: string }[] = a.field === "kind"
                    ? (["expense", "debt_receivable"] as DraftKind[]).map((k) => ({ label: t(DRAFT_KIND_LABEL[k]), value: k }))
                    : ids.map((id) => ({ label: accounts.find((x) => x.id === id)?.name ?? id, value: id }));
                  return (
                    <div key={a.field} className="space-y-1.5">
                      <p className="text-sm text-amber-900 dark:text-amber-100">{t(`amb.${a.field}.${a.reason}` as MsgKey, { person: d.person || "?" })}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {options.map((o) => (
                          <button key={o.value} type="button" onClick={() => patch(d.key, a.field === "kind" ? { kind: o.value as DraftKind, categoryId: "" } : { [a.field]: o.value } as Partial<Draft>)}
                            className="rounded-full border border-amber-400 bg-white px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-100">{o.label}</button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(() => {
              const dups = findDuplicates(d, recent);
              if (!dups.length) return null;
              return (
                <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/30" data-testid="dup-warning">
                  <p className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200"><TriangleAlert className="h-4 w-4" /> {t("dup.title")}</p>
                  <p className="text-amber-900 dark:text-amber-100">{t("dup.body", { n: dups.length, what: dups[0].description || dups[0].merchant || formatRupiah(dups[0].amount) })}</p>
                  <label className="flex items-center gap-2 text-amber-900 dark:text-amber-100">
                    <input type="checkbox" data-testid="dup-ok" checked={!!dupOk[d.key]} onChange={(e) => setDupOk((m) => ({ ...m, [d.key]: e.target.checked }))} className="h-4 w-4" />
                    {t("dup.keep")}
                  </label>
                </div>
              );
            })()}

            {d.error && <p className="flex items-start gap-1.5 text-sm text-red-600 dark:text-red-400"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {d.error}</p>}

            <Field label={t("rv.amountRp")}>
              <Input inputMode="numeric" value={formatAmountInput(d.amount)} onChange={(e) => patch(d.key, { amount: parseAmount(e.target.value) })} placeholder="0" className="text-lg font-semibold" />
              <ZeroKeys value={d.amount} onChange={(n) => patch(d.key, { amount: n })} className="mt-2" />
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
                  {sortWithChildren(cats(d.kind)).map((c) => <option key={c.id} value={c.id}>{categoryLabel(c, categories)}</option>)}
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

            {(() => {
              const im = draftImpact(d, accounts);
              if (!im) return null;
              return (
                <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60" data-testid="draft-impact">
                  <p className="font-medium">{t("imp.title")}</p>
                  <ul className="mt-1.5 space-y-1">
                    {im.lines.map((l) => (
                      <li key={l.accountId} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">{accounts.find((a) => a.id === l.accountId)?.name}</span>
                        <span className="tabular shrink-0">{formatRupiah(l.before)} → <b>{formatRupiah(l.after)}</b></span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-xs text-slate-500">{t(`imp.note.${im.nature}` as MsgKey)}</p>
                  {im.overdraft && <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300" data-testid="imp-overdraft">{t("imp.overdraft")}</p>}
                </div>
              );
            })()}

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

        {pending > 0 && <p className="text-center text-sm font-medium text-amber-700 dark:text-amber-300" role="status">{t("amb.confirmFirst", { n: pending })}</p>}
        {dupCount > 0 && <p className="text-center text-sm font-medium text-amber-700 dark:text-amber-300" role="status">{t("dup.confirmFirst", { n: dupCount })}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
          <Button onClick={saveAll} loading={saving} disabled={drafts.length === 0 || pending > 0 || dupCount > 0}>{drafts.length > 1 ? t("rv.saveN", { n: drafts.length }) : t("common.save")}</Button>
        </div>
      </div>
    </Modal>
  );
}
