"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CategoryDonut, IncomeExpenseBar } from "@/components/lazy-charts";
import { ArrowDownRight, ArrowUpRight, FileSpreadsheet, FileText, FileDown } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardTitle, EmptyState, Input, Skeleton } from "@/components/ui";
import { IconBadge } from "@/components/category-icon";
import { useLocale, useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import type { TFn } from "@/i18n/translate";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { formatCompact, formatDate, formatDayLabel, formatMonthLabel, formatRupiah } from "@/lib/format";
import { deviceTimeZone, financialRange, toDateInput } from "@/lib/periods";
import { usePeriodCfg } from "@/lib/period-prefs";
import type { PeriodConfig } from "@/lib/financial-period";
import type { ExportRow, ReportData } from "@/server/reports";
import { cn, friendlyError } from "@/lib/utils";

type Key = "month" | "lastmonth" | "3months" | "year" | "custom";
const OPTIONS: { key: Key; label: MsgKey }[] = [
  { key: "month", label: "period.month" }, { key: "lastmonth", label: "rp.lastMonth" }, { key: "3months", label: "rp.3months" },
  { key: "year", label: "period.year" }, { key: "custom", label: "period.custom" },
];
const INCOME = "#47745D";
const EXPENSE = "#dc2626";

function rangeFor(key: Key, custom: { from: string; to: string }, t: TFn, cfg: PeriodConfig | null) {
  const n = new Date();
  if (cfg?.mode === "payday" && (key === "month" || key === "lastmonth")) {
    const r = financialRange(cfg, n, key === "lastmonth" ? 1 : 0);
    const last = new Date(r.end.getFullYear(), r.end.getMonth(), r.end.getDate() - 1);
    return { ...r, label: t("rp.range", { from: formatDate(toDateInput(r.start)), to: formatDate(toDateInput(last)) }) };
  }
  const first = (y: number, m: number) => new Date(y, m, 1);
  switch (key) {
    case "lastmonth": return { start: first(n.getFullYear(), n.getMonth() - 1), end: first(n.getFullYear(), n.getMonth()), label: formatMonthLabel(`${first(n.getFullYear(), n.getMonth() - 1).getFullYear()}-${String(first(n.getFullYear(), n.getMonth() - 1).getMonth() + 1).padStart(2, "0")}`) };
    case "3months": return { start: first(n.getFullYear(), n.getMonth() - 2), end: first(n.getFullYear(), n.getMonth() + 1), label: t("rp.last3") };
    case "year": return { start: first(n.getFullYear(), 0), end: first(n.getFullYear() + 1, 0), label: t("rp.yearOf", { y: n.getFullYear() }) };
    case "custom": {
      const [fy, fm, fd] = custom.from.split("-").map(Number);
      const [ty, tm, td] = custom.to.split("-").map(Number);
      const s = new Date(fy, fm - 1, fd), e = new Date(ty, tm - 1, td + 1);
      return { start: s, end: e > s ? e : new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1), label: t("rp.range", { from: formatDate(custom.from), to: formatDate(custom.to) }) };
    }
    default: return { start: first(n.getFullYear(), n.getMonth()), end: first(n.getFullYear(), n.getMonth() + 1), label: formatMonthLabel(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`) };
  }
}

function Delta({ cur, prev, goodWhenUp }: { cur: number; prev: number; goodWhenUp: boolean }) {
  const t = useT();
  if (prev <= 0) return <p className="mt-1 text-xs text-slate-500">{t("rp.noCompare")}</p>;
  const pct = ((cur - prev) / prev) * 100;
  if (Math.abs(pct) < 0.5) return <p className="mt-1 text-xs text-slate-500">{t("rp.same")}</p>;
  const up = pct > 0;
  const good = up === goodWhenUp;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return <p className={cn("mt-1 flex items-center gap-0.5 text-xs font-medium", good ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}><Icon className="h-3.5 w-3.5" />{t("rp.vsPrev", { pct: Math.abs(pct).toFixed(0) })}</p>;
}

export function ReportsView() {
  const t = useT();
  const locale = useLocale();
  const [key, setKey] = useState<Key>("month");
  const [custom, setCustom] = useState({ from: toDateInput(new Date()), to: toDateInput(new Date()) });
  const [data, setData] = useState<ReportData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const pcfg = usePeriodCfg();
  const range = useMemo(() => rangeFor(key, custom, t, pcfg), [key, custom, t, pcfg]);
  const params = useMemo(() => ({ start: range.start.toISOString(), end: range.end.toISOString(), tz: deviceTimeZone() }), [range]);

  const load = useCallback(async () => {
    if (!pcfg) return;
    try { setData(await api<ReportData>("/api/reports", { query: params })); } catch (e) { toast.error(friendlyError(e)); }
  }, [params, pcfg]);
  useEffect(() => { setData(null); load(); }, [load]);
  useDataChanged(load);

  async function download(format: "csv" | "xlsx") {
    setBusy(format);
    try {
      const qs = new URLSearchParams({ ...params, format, label: range.label }).toString();
      const res = await fetch(`/api/export?${qs}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? t("rp.exportFail"));
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `keuangan.${format}`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast.success(format === "xlsx" ? t("rp.xlsxDone") : t("rp.csvDone"));
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(null);
  }

  async function pdf() {
    if (!data) return;
    setBusy("pdf");
    try {
      const { rows } = await api<{ rows: ExportRow[] }>("/api/export", { query: { ...params, format: "json" } });
      const { downloadReportPdf } = await import("@/lib/pdf-report");
      await downloadReportPdf(data, rows, range.label, t("ex.pdf.file", { d: toDateInput(range.start) }), data.totals.tx_count > rows.length, locale);
      toast.success(t("rp.pdfDone"));
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(null);
  }

  const tot = data?.totals;
  const chart = (data?.series ?? []).map((s) => ({ ...s, label: data?.granularity === "day" ? formatDayLabel(s.bucket) : formatMonthLabel(s.bucket, false) }));
  const empty = data && data.totals.tx_count === 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-bold">{t("rp.title")}</h1>

      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
        <div className="flex gap-2">
          {OPTIONS.map((o) => (
            <button key={o.key} onClick={() => setKey(o.key)} aria-pressed={key === o.key}
              className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium", key === o.key ? "border-brand-700 bg-brand-700 text-white" : "border-slate-200 dark:border-slate-700")}>{t(o.key === "month" && pcfg?.mode === "payday" ? "period.payday" : o.label)}</button>
          ))}
        </div>
      </div>
      {key === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Input type="date" aria-label={t("tx.from")} value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <Input type="date" aria-label={t("tx.to")} value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
      <p className="px-1 text-sm text-slate-500">{range.label}</p>

      {!data ? <Skeleton className="h-64" /> : (
        <>
          <div data-testid="rp-kpi" className="grid grid-cols-2 gap-x-4 gap-y-5 border-b border-slate-200/70 pb-5 lg:grid-cols-4 dark:border-slate-800">
            <div className="min-w-0"><p className="text-xs text-slate-500">{t("common.income")}</p><p className="tabular mt-1 truncate text-lg font-bold text-income dark:text-income-dark">{formatRupiah(tot!.income)}</p><Delta cur={tot!.income} prev={data.previous.income} goodWhenUp /></div>
            <div className="min-w-0"><p className="text-xs text-slate-500">{t("common.expense")}</p><p className="tabular mt-1 truncate text-lg font-bold text-expense dark:text-expense-dark">{formatRupiah(tot!.expense)}</p><Delta cur={tot!.expense} prev={data.previous.expense} goodWhenUp={false} /></div>
            <div className="min-w-0"><p className="text-xs text-slate-500">{t("rp.diff")}</p><p className={cn("tabular mt-1 truncate text-lg font-bold", tot!.net < 0 && "text-expense dark:text-expense-dark")}>{formatRupiah(tot!.net)}</p><p className="mt-1 text-xs text-slate-500">{tot!.savings_rate === null ? "—" : t("rp.ofIncome", { pct: tot!.savings_rate.toFixed(0) })}</p></div>
            <div className="min-w-0"><p className="text-xs text-slate-500">{t("rp.avgDaily")}</p><p className="tabular mt-1 truncate text-lg font-bold">{formatRupiah(Math.round(tot!.avg_daily_expense))}</p><p className="mt-1 text-xs text-slate-500">{t("tx.count", { n: tot!.tx_count })}</p></div>
          </div>

          <section className="border-t border-slate-200/70 pt-5 dark:border-slate-800">
            <CardTitle>{t("rp.download")}</CardTitle>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button variant="secondary" onClick={() => download("xlsx")} loading={busy === "xlsx"}><FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)</Button>
              <Button variant="secondary" onClick={() => download("csv")} loading={busy === "csv"}><FileText className="h-4 w-4" /> CSV</Button>
              <Button variant="secondary" onClick={pdf} loading={busy === "pdf"}><FileDown className="h-4 w-4" /> PDF</Button>
            </div>
            <p className="mt-2 text-xs text-slate-500">{t("rp.downloadNote")}</p>
          </section>

          {empty ? <section className="border-t border-slate-200/70 pt-5 dark:border-slate-800"><EmptyState icon={<FileText className="h-6 w-6" />} title={t("rp.empty")} /></section> : (
            <>
              <section className="border-t border-slate-200/70 pt-5 dark:border-slate-800">
                <CardTitle>{data.granularity === "day" ? t("rp.perDay") : t("rp.perMonth")}</CardTitle>
                <div className="h-64">
                  <IncomeExpenseBar data={chart} incomeName={t("common.income")} expenseName={t("common.expense")} animate={false} />
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <CategoryCard title={t("rp.expByCat")} rows={data.expense_by_category} />
                <CategoryCard title={t("rp.incByCat")} rows={data.income_by_category} />
              </div>

              <section className="border-t border-slate-200/70 pt-5 dark:border-slate-800">
                <CardTitle>{t("rp.perAccount")}</CardTitle>
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("rp.perAccount")}>
                  <table className="w-full min-w-[30rem] text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2 font-semibold">{t("common.account")}</th><th className="px-2 text-right font-semibold">{t("rp.in")}</th><th className="px-2 text-right font-semibold">{t("rp.out")}</th><th className="pl-2 text-right font-semibold">{t("common.balance")}</th></tr></thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.by_account.map((a) => (
                        <tr key={a.id}><td className="py-2 pr-2 font-medium">{a.name}</td><td className="tabular px-2 text-right text-income dark:text-income-dark">{formatRupiah(a.income)}</td><td className="tabular px-2 text-right text-expense dark:text-expense-dark">{formatRupiah(a.expense)}</td><td className="tabular pl-2 text-right font-semibold">{formatRupiah(a.balance)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {data.top_expenses.length > 0 && (
                <section className="border-t border-slate-200/70 pt-5 dark:border-slate-800">
                  <CardTitle>{t("rp.topExpenses")}</CardTitle>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.top_expenses.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{x.description || x.category_name || t("rp.expenseWord")}</p><p className="truncate text-xs text-slate-500">{x.category_name ?? t("rp.uncategorized")} · {x.account_name} · {formatDate(x.occurred_at)}</p></div>
                        <p className="tabular text-sm font-semibold text-expense dark:text-expense-dark">{formatRupiah(x.amount)}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function CategoryCard({ title, rows }: { title: string; rows: ReportData["expense_by_category"] }) {
  if (!rows.length) return null;
  return (
    <section className="border-t border-slate-200/70 pt-5 dark:border-slate-800">
      <CardTitle>{title}</CardTitle>
      <div className="h-44">
        <CategoryDonut data={rows.map((r) => ({ name: r.name, total: Number(r.total), color: r.color }))} inner="55%" outer="85%" animate={false} />
      </div>
      <ul className="mt-2 space-y-2">
        {rows.slice(0, 8).map((r) => (
          <li key={r.name} className="flex items-center gap-2.5">
            <IconBadge icon={r.icon} color={r.color} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
            <span className="tabular text-xs text-slate-500">{r.pct.toFixed(0)}%</span>
            <span className="tabular w-28 text-right text-sm font-medium">{formatRupiah(r.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
