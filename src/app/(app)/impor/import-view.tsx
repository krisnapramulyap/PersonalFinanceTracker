"use client";
import { categoryLabel, sortWithChildren } from "@/lib/category-keys";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, FileUp, History, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AccountSelect, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, Select, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api, ApiError } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { applyTemplate, detectTemplate, TEMPLATES, type TemplateId } from "@/lib/import/templates";
import { detectMapping, normalizeRows, parseCsv, suggestCategory, type Mapping } from "@/lib/import/statement";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { deviceTimeZone } from "@/lib/periods";
import { cn, friendlyError } from "@/lib/utils";

interface Row { key: number; line: number; date: string; description: string; amount: number; kind: "income" | "expense"; categoryId: string; dup: boolean; include: boolean }
interface Hist { id: string; file_name: string; row_count: number; imported_count: number; skipped_count: number; created_at: string; account_name: string | null; remaining: number }

const MAX_BYTES = 4_000_000;
const FIELDS: { key: keyof Omit<Mapping, "headerRow">; label: MsgKey }[] = [
  { key: "date", label: "im.fDate" }, { key: "description", label: "im.fDesc" }, { key: "debit", label: "im.fDebit" },
  { key: "credit", label: "im.fCredit" }, { key: "amount", label: "im.fAmount" }, { key: "type", label: "im.fType" },
];

export function ImportView() {
  const t = useT();
  const { accounts, categories } = useRef2(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [account, setAccount] = useState("");
  const [fileName, setFileName] = useState("");
  const [raw, setRaw] = useState<string[][] | null>(null);
  const [tpl, setTpl] = useState<TemplateId | "auto">("auto");
  const [table, setTable] = useState<string[][] | null>(null);
  const [detectedTpl, setDetectedTpl] = useState<TemplateId>("generic");
  const [map, setMap] = useState<Mapping | null>(null);
  const [year, setYear] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [history, setHistory] = useState<Hist[] | null>(null);
  const [undo, setUndo] = useState<Hist | null>(null);

  useEffect(() => { if (accounts[0]) setAccount((cur) => cur || accounts[0].id); }, [accounts]); // update fungsional: jangan menimpa pilihan pengguna

  const loadHistory = useCallback(() => {
    api<{ rows: Hist[] }>("/api/import/history").then((r) => setHistory(r.rows)).catch(() => setHistory([]));
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const parsed = useMemo(() => (table && map ? normalizeRows(table, map, { defaultYear: Number(year) || undefined }) : null), [table, map, year]);

  // setiap kali hasil normalisasi berubah: bangun daftar baris + saran kategori + tandai duplikat
  useEffect(() => {
    if (!parsed || !account) { setRows([]); return; }
    let cancelled = false;
    const base: Row[] = parsed.rows.map((r, i) => ({
      key: i, line: r.line, date: r.date, description: r.description, amount: r.amount, kind: r.kind,
      categoryId: suggestCategory(r.description, r.kind, categories) ?? "", dup: false, include: true,
    }));
    setRows(base);
    if (!base.length) return;
    api<{ duplicates: boolean[] }>("/api/import/check", { body: { account_id: account, rows: base.map((r) => ({ date: r.date, kind: r.kind, amount: r.amount, description: r.description })) } })
      .then((c) => { if (!cancelled) setRows(base.map((r, i) => ({ ...r, dup: c.duplicates[i], include: !c.duplicates[i] }))); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [parsed, account, categories]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setResult(null);
    if (file.size > MAX_BYTES) return toast.error(t("im.tooBig"));
    const lower = file.name.toLowerCase();
    setBusy(true);
    try {
      let grid: string[][];
      if (lower.endsWith(".csv") || lower.endsWith(".txt")) grid = parseCsv(await file.text());
      else if (lower.endsWith(".xlsx")) {
        const res = await fetch("/api/import/parse", { method: "POST", body: file, credentials: "same-origin" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new ApiError(json.error ?? t("im.readFail"), res.status);
        grid = json.rows;
        if (json.truncated) toast.warning(t("im.truncated"));
      } else throw new Error(t("im.badFormat"));
      if (!grid.length) throw new Error(t("im.empty"));
      const det = detectTemplate(grid);
      const applied = applyTemplate(grid, det);
      const m = detectMapping(applied.grid);
      setFileName(file.name); setRaw(grid); setTpl("auto"); setDetectedTpl(det); setTable(applied.grid); setMap(m);
      if (m.date < 0 || (m.debit < 0 && m.credit < 0 && m.amount < 0)) toast.warning(t("im.noDetect"));
    } catch (e) {
      toast.error(friendlyError(e));
    }
    setBusy(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  function pickTemplate(v: TemplateId | "auto") {
    if (!raw) return;
    setTpl(v);
    const applied = applyTemplate(raw, v === "auto" ? detectedTpl : v);
    setTable(applied.grid); setMap(detectMapping(applied.grid));
    if (v !== "auto" && v !== "generic" && applied.id === "generic") toast.warning(t("im.tplMismatch"));
  }

  function reset() { setRaw(null); setTpl("auto"); setTable(null); setMap(null); setRows([]); setFileName(""); setResult(null); setYear(""); }

  const chosen = rows.filter((r) => r.include);
  const totals = useMemo(() => ({
    income: chosen.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0),
    expense: chosen.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0),
  }), [chosen]);

  async function commit() {
    if (!chosen.length) return toast.error(t("im.pickOne"));
    setBusy(true);
    try {
      const r = await api<{ imported: number; skipped: number }>("/api/import/commit", {
        body: { account_id: account, file_name: fileName, tz: deviceTimeZone(), rows: chosen.map((x) => ({ date: x.date, kind: x.kind, amount: x.amount, description: x.description, category_id: x.categoryId || null })) },
      });
      setResult(r); setTable(null); setMap(null); setRows([]);
      emitDataChanged(); loadHistory();
      toast.success(t("im.imported", { n: r.imported }));
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }

  async function doUndo() {
    if (!undo) return;
    setBusy(true);
    try {
      const r = await api<{ removed: number }>(`/api/import/${undo.id}`, { method: "DELETE" });
      toast.success(t("im.undone", { n: r.removed }));
      emitDataChanged(); loadHistory();
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false); setUndo(null);
  }

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const colName = (i: number) => (table && map && map.headerRow >= 0 && table[map.headerRow][i]) || t("im.column", { n: i + 1 });
  const colCount = table ? Math.max(...table.slice(0, 30).map((r) => r.length)) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-bold">{t("im.title")}</h1>

      {result && (
        <section data-testid="im-result" className="rounded-lg border border-income/30 bg-income-soft p-4 dark:border-income-dark/30 dark:bg-income-dark/10">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-income dark:text-income-dark" />
            <div className="text-sm">
              <p className="font-semibold">{t("im.okTitle", { n: result.imported })}</p>
              {result.skipped > 0 && <p className="text-slate-600 dark:text-slate-300">{t("im.skippedNote", { n: result.skipped })}</p>}
              <div className="mt-2 flex gap-3"><Link href="/transaksi" className="font-semibold text-brand-700 dark:text-brand-400">{t("im.viewTx")}</Link><button onClick={reset} className="font-semibold text-brand-700 dark:text-brand-400">{t("im.another")}</button></div>
            </div>
          </div>
        </section>
      )}

      {!table && (
        <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
          <div className="space-y-4">
            <AccountSelect id="im-acc" label={t("im.destAccount")} accounts={accounts} value={account} onChange={setAccount} hint={t("im.destHint")} />
            <input ref={fileInput} type="file" accept=".csv,.txt,.xlsx" className="sr-only" id="im-file" aria-label={t("im.pickFileAria")} onChange={(e) => onFile(e.target.files?.[0])} />
            <label htmlFor="im-file" className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-8 text-center hover:border-brand-400 dark:border-slate-700", busy && "pointer-events-none opacity-60")}>
              <Upload className="h-7 w-7 text-slate-400" />
              <span className="text-sm font-semibold">{busy ? t("im.reading") : t("im.pickFile")}</span>
              <span className="text-xs text-slate-500">{t("im.fileNote")}</span>
            </label>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
              <li>{t("im.tip1")}</li>
              <li>{t("im.tip2")}</li>
              <li>{t("im.tip3")}</li>
            </ul>
          </div>
        </section>
      )}

      {table && map && (
        <>
          <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <FileUp className="h-5 w-5 text-slate-500" />
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{fileName}</p>
              <Button variant="secondary" className="h-9" onClick={reset}>{t("im.change")}</Button>
            </div>
            <AccountSelect id="im-acc2" label={t("im.destAccount")} accounts={accounts} value={account} onChange={setAccount} />
            <label className="mt-3 block text-xs font-medium text-slate-600 dark:text-slate-300">{t("im.template")}
              <Select className="mt-1 h-10" data-testid="im-template" value={tpl} onChange={(e) => pickTemplate(e.target.value as TemplateId | "auto")} aria-label={t("im.template")}>
                <option value="auto">{detectedTpl === "generic" ? t("im.tplAuto") : t("im.tplAutoFound", { name: TEMPLATES.find((x) => x.id === detectedTpl)?.name ?? "" })}</option>
                {TEMPLATES.map((x) => <option key={x.id} value={x.id}>{x.id === "generic" ? t("im.tplGeneric") : x.name}</option>)}
              </Select>
            </label>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-brand-700 dark:text-brand-400">{t("im.detected")}</summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FIELDS.map((f) => (
                  <label key={f.key} className="block text-xs font-medium text-slate-600 dark:text-slate-300">{t(f.label)}
                    <Select className="mt-1 h-10" value={map[f.key]} onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })} aria-label={t(f.label)}>
                      <option value={-1}>{t("im.none")}</option>
                      {Array.from({ length: colCount }, (_, i) => <option key={i} value={i}>{colName(i)}</option>)}
                    </Select>
                  </label>
                ))}
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">{t("im.headerRow")}
                  <Select className="mt-1 h-10" value={map.headerRow + 1} onChange={(e) => setMap({ ...map, headerRow: Number(e.target.value) - 1 })} aria-label={t("im.headerAria")}>
                    {Array.from({ length: Math.min(table.length, 26) }, (_, i) => <option key={i} value={i}>{i === 0 ? t("im.noHeader") : t("im.rowN", { n: i })}</option>)}
                  </Select>
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">{t("im.year")}
                  <input className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800" inputMode="numeric" maxLength={4} placeholder={t("im.yearPh")} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} />
                </label>
              </div>
            </details>
          </section>

          {!parsed ? <Skeleton className="h-40" /> : (
            <>
              <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
                <p className="text-sm"><span className="font-semibold">{t("im.rowsRead", { n: parsed.rows.length })}</span>
                  {parsed.skipped.length > 0 && <>, <span className="text-orange-600">{t("im.rowsSkipped", { n: parsed.skipped.length })}</span></>}
                  {rows.some((r) => r.dup) && <>, <span className="text-slate-500">{t("im.rowsDup", { n: rows.filter((r) => r.dup).length })}</span></>}.</p>
                <p className="mt-1 text-xs text-slate-500">{t("im.selected", { n: chosen.length, inc: formatRupiah(totals.income), exp: formatRupiah(totals.expense) })}</p>
                <div className="mt-2 flex gap-3 text-xs font-semibold text-brand-700 dark:text-brand-400">
                  <button onClick={() => setRows((rs) => rs.map((r) => ({ ...r, include: true })))}>{t("im.selectAll")}</button>
                  <button onClick={() => setRows((rs) => rs.map((r) => ({ ...r, include: false })))}>{t("im.clear")}</button>
                </div>
                {parsed.skipped.length > 0 && (
                  <details className="mt-2 text-xs text-slate-500">
                    <summary className="cursor-pointer">{t("im.viewSkipped")}</summary>
                    <ul className="mt-1 space-y-0.5">{parsed.skipped.slice(0, 30).map((s) => <li key={s.line} className="truncate">{t("im.skipLine", { line: s.line, reason: t(s.reason), raw: s.raw })}</li>)}</ul>
                  </details>
                )}
              </section>

              {rows.length === 0 ? <p className="text-sm text-slate-500">{t("im.noRows")}</p> : (
                <ul className="space-y-2">
                  {rows.map((r) => (
                    <li key={r.key} className={cn("rounded-2xl border bg-white p-3 dark:bg-slate-900", r.include ? "border-slate-200 dark:border-slate-800" : "border-slate-100 opacity-60 dark:border-slate-800")}>
                      <div className="flex items-start gap-3">
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={r.include} onChange={(e) => update(r.key, { include: e.target.checked })} aria-label={t("im.importRowAria", { n: r.line })} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{r.description || t("im.noDesc")}</p>
                          <p className="text-xs text-slate-500">{formatDate(r.date)}{r.dup && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t("im.alreadyImported")}</span>}</p>
                        </div>
                        <p className={cn("tabular shrink-0 text-sm font-semibold", r.kind === "income" ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>{r.kind === "income" ? "+" : "−"}{formatRupiah(r.amount)}</p>
                      </div>
                      <div className="mt-2 grid grid-cols-[8.75rem_minmax(0,1fr)] gap-2 pl-7">
                        <Select className="h-9 text-xs" aria-label={t("im.kindAria")} value={r.kind} onChange={(e) => { const kind = e.target.value as Row["kind"]; update(r.key, { kind, categoryId: suggestCategory(r.description, kind, categories) ?? "" }); }}>
                          <option value="expense">{t("common.expense")}</option><option value="income">{t("common.income")}</option>
                        </Select>
                        <Select className="h-9 text-xs" aria-label={t("common.category")} value={r.categoryId} onChange={(e) => update(r.key, { categoryId: e.target.value })}>
                          <option value="">{t("im.noCategory")}</option>
                          {sortWithChildren(categories.filter((c) => c.kind === r.kind)).map((c) => <option key={c.id} value={c.id}>{categoryLabel(c, categories)}</option>)}
                        </Select>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="sticky bottom-20 z-10 sm:bottom-4">
                <Button className="w-full shadow-lg" onClick={commit} loading={busy} disabled={!chosen.length}>{t("im.importN", { n: chosen.length })}</Button>
              </div>
            </>
          )}
        </>
      )}

      <section className="space-y-2">
        <h2 className="flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300"><History className="h-4 w-4" /> {t("im.history")}</h2>
        {history === null ? <Skeleton className="h-16" /> : history.length === 0 ? <p className="px-1 text-sm text-slate-500">{t("im.noHistory")}</p> : (
          <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{h.file_name}</p>
                    <p className="truncate text-xs text-slate-500">{formatDateTime(h.created_at)} · {h.account_name ?? t("im.accountGone")} · {t("im.entered", { n: h.imported_count })}{h.skipped_count ? `, ${t("im.skippedN", { n: h.skipped_count })}` : ""}</p>
                  </div>
                  {Number(h.remaining) > 0 && <button onClick={() => setUndo(h)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40" aria-label={t("im.undoAria", { name: h.file_name })}><Trash2 className="h-4 w-4" /></button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>

      <ConfirmDialog open={!!undo} danger loading={busy} title={t("im.undoTitle")} confirmLabel={t("im.undoBtn")}
        message={t("im.undoMsg", { n: undo?.remaining ?? 0, name: undo?.file_name ?? "" })} onConfirm={doUndo} onCancel={() => setUndo(null)} />
    </div>
  );
}
