"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  ArrowDownLeft, ArrowUpRight, CalendarClock, HandCoins, PiggyBank, Receipt, Scale, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useQuickAdd } from "@/components/app-shell";
import { Button, Card, CardTitle, EmptyState, Input, Skeleton } from "@/components/ui";
import { TxRow } from "@/components/tx-row";
import { useDataChanged } from "@/lib/events";
import { formatCompact, formatDayLabel, formatMonthLabel, formatRupiah } from "@/lib/format";
import { deviceTimeZone, getRange, PERIOD_LABELS, toDateInput, type PeriodKey } from "@/lib/periods";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import type { DashboardSummary } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const INCOME = "#059669";
const EXPENSE = "#dc2626";
const PERIODS: PeriodKey[] = ["today", "week", "month", "year", "custom"];

export function DashboardView() {
  const t = useT();
  const quickAdd = useQuickAdd();
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [custom, setCustom] = useState({ from: toDateInput(new Date()), to: toDateInput(new Date()) });
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { start, end } = getRange(period, custom);
    try {
      setData(await api<DashboardSummary>("/api/dashboard", { query: { start: start.toISOString(), end: end.toISOString(), tz: deviceTimeZone() } }));
    } catch (error) {
      toast.error(friendlyError(error));
    }
    setLoading(false);
  }, [period, custom]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);
  useDataChanged(load);

  const periodLabel = period === "custom" ? t("period.selected") : t(PERIOD_LABELS[period]).toLowerCase();

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold">{t("dash.title")}</h1>
        <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
          <div className="flex w-max gap-1.5">
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "h-9 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition",
                  period === p ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700",
                )}
              >
                {t(PERIOD_LABELS[p])}
              </button>
            ))}
          </div>
        </div>
      </header>

      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="w-auto" aria-label={t("tx.from")} />
          <span className="text-slate-400">–</span>
          <Input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="w-auto" aria-label={t("tx.to")} />
        </div>
      )}

      {loading || !data ? <DashboardSkeleton /> : <Content data={data} periodLabel={periodLabel} onAdd={() => quickAdd()} />}
    </div>
  );
}

function Content({ data, periodLabel, onAdd }: { data: DashboardSummary; periodLabel: string; onAdd: () => void }) {
  const t = useT();
  const isEmpty = data.recent.length === 0 && data.total_balance === 0;
  const series = useMemo(
    () => data.series.map((s) => ({
      ...s,
      label: data.granularity === "day" ? formatDayLabel(s.bucket) : formatMonthLabel(s.bucket),
    })),
    [data],
  );
  const monthly = useMemo(() => data.monthly.map((m) => ({ ...m, label: formatMonthLabel(m.month, false) })), [data]);
  const catTotal = data.by_category.reduce((s, c) => s + Number(c.total), 0);

  return (
    <>
      {/* Saldo utama */}
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-5 text-white shadow-card sm:p-6">
        <p className="flex items-center gap-2 text-sm text-brand-100"><Wallet className="h-4 w-4" /> {t("dash.balance")}</p>
        <p className="tabular mt-1 text-3xl font-bold sm:text-4xl">{formatRupiah(data.total_balance)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/10 p-3">
            <p className="flex items-center gap-1 text-xs text-brand-100"><ArrowDownLeft className="h-3.5 w-3.5" /> {t("common.income")}</p>
            <p className="tabular mt-0.5 truncate text-base font-semibold sm:text-lg">{formatRupiah(data.income)}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="flex items-center gap-1 text-xs text-brand-100"><ArrowUpRight className="h-3.5 w-3.5" /> {t("common.expense")}</p>
            <p className="tabular mt-0.5 truncate text-base font-semibold sm:text-lg">{formatRupiah(data.expense)}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-brand-100">
          {t("dash.net", { period: periodLabel })}{" "}
          <b className="tabular text-white">{data.net >= 0 ? "+" : "−"}{formatRupiah(Math.abs(data.net))}</b>
        </p>
      </section>

      {isEmpty && (
        <Card>
          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title={t("dash.empty")}
            description={t("dash.emptyDesc")}
            action={<Button onClick={onAdd}>{t("dash.emptyAction")}</Button>}
          />
        </Card>
      )}

      {/* Ringkasan */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={PiggyBank} label={t("dash.saved")} value={data.savings_total} href="/tabungan" />
        <Stat icon={HandCoins} label={t("dash.debt")} value={data.debt_payable} tone="expense" href="/utang-piutang" />
        <Stat icon={Scale} label={t("dash.receivable")} value={data.debt_receivable} tone="income" href="/utang-piutang" />
        <Stat icon={Receipt} label={t("dash.unpaid")} value={data.unpaid_bills} tone="warning" href="/tagihan"
          sub={data.unpaid_bills_count ? t("dash.unpaidSub", { n: data.unpaid_bills_count }) : t("dash.none")} />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle>{t("dash.chart")}</CardTitle>
          {series.length === 0 ? (
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title={t("dash.noTxPeriod")} />
          ) : (
            <div className="h-60 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => formatCompact(Number(v))} />
                  <Tooltip cursor={{ fill: "rgba(100,116,139,0.1)" }} content={<MoneyTooltip />} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="income" name={t("common.income")} fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="expense" name={t("common.expense")} fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle>{t("dash.byCat")}</CardTitle>
          {data.by_category.length === 0 ? (
            <EmptyState icon={<Receipt className="h-5 w-5" />} title={t("dash.noExpense")} />
          ) : (
            <>
              <div className="relative mx-auto h-44 w-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.by_category} dataKey="total" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">
                      {data.by_category.map((c, i) => <Cell key={c.id ?? i} fill={c.color} />)}
                    </Pie>
                    <Tooltip content={<MoneyTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] text-slate-500">{t("common.total")}</span>
                  <span className="tabular text-sm font-bold">{formatCompact(catTotal)}</span>
                </div>
              </div>
              <ul className="mt-3 space-y-2">
                {data.by_category.slice(0, 5).map((c, i) => (
                  <li key={c.id ?? i} className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="tabular text-slate-500">{Math.round((Number(c.total) / catTotal) * 100)}%</span>
                    <span className="tabular w-24 text-right font-medium">{formatRupiah(c.total)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>{t("dash.compare")}</CardTitle>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => formatCompact(Number(v))} />
                <Tooltip cursor={{ fill: "rgba(100,116,139,0.1)" }} content={<MoneyTooltip />} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="income" name={t("common.income")} fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="expense" name={t("common.expense")} fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardTitle action={<Link href="/transaksi" className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("dash.viewAll")}</Link>}>
            {t("dash.recent")}
          </CardTitle>
          {data.recent.length === 0 ? (
            <EmptyState icon={<Wallet className="h-5 w-5" />} title={t("dash.empty")} />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recent.map((tx) => <TxRow key={tx.id} tx={tx} />)}
            </ul>
          )}
        </Card>
      </section>
    </>
  );
}

function Stat({ icon: Icon, label, value, tone, href, sub }: {
  icon: typeof Wallet; label: string; value: number; tone?: "income" | "expense" | "warning"; href: string; sub?: string;
}) {
  const color = tone === "income" ? "text-income dark:text-income-dark" : tone === "expense" ? "text-expense dark:text-expense-dark" : tone === "warning" ? "text-warning dark:text-warning-dark" : "text-brand-700 dark:text-brand-400";
  return (
    <Link href={href} className="rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-card transition hover:border-brand-300 dark:border-slate-800 dark:bg-slate-900">
      <p className="flex items-center gap-1.5 text-xs text-slate-500"><Icon className={cn("h-4 w-4", color)} /> {label}</p>
      <p className="tabular mt-1 truncate text-lg font-bold">{formatRupiah(value)}</p>
      {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
    </Link>
  );
}

function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: { label?: string } }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      {(label ?? payload[0].payload?.label) && <p className="mb-1 font-semibold">{label ?? payload[0].payload?.label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-slate-500">{p.name}</span>
          <span className="tabular ml-auto font-semibold">{formatRupiah(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-40" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      <Skeleton className="h-72" />
    </div>
  );
}
