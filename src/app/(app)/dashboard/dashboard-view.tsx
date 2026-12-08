"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarClock, HandCoins, Minus, PiggyBank, Plus, Receipt, Scale, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useQuickAdd } from "@/components/quick-add";
import { Button, Card, CardTitle, EmptyState, Input, Skeleton } from "@/components/ui";
import { Money } from "@/components/animated-number";
import { Checklist } from "@/components/checklist";
import { TxRow } from "@/components/tx-row";
import { CategoryDonut, IncomeExpenseBar } from "@/components/lazy-charts";
import { useDataChanged } from "@/lib/events";
import { formatCompact, formatDayLabel, formatMonthLabel, formatRupiah } from "@/lib/format";
import { usePeriodCfg } from "@/lib/period-prefs";
import { useTracking } from "@/lib/tracking-client";
import { resolveWidgets, type WidgetId } from "@/lib/tracking";
import { deviceTimeZone, getRange, periodLabelKey, toDateInput, type PeriodKey } from "@/lib/periods";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import type { DashboardSummary } from "@/lib/types";

interface NetWorth {
  assets: { accounts: number; receivables: number; total: number };
  liabilities: { credit_cards: number; borrowed: number; total: number };
  net_worth: number;
}
import { cn, friendlyError } from "@/lib/utils";

const PERIODS: PeriodKey[] = ["today", "week", "month", "year", "custom"];

export function DashboardView() {
  const t = useT();
  const quickAdd = useQuickAdd();
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [custom, setCustom] = useState({ from: toDateInput(new Date()), to: toDateInput(new Date()) });
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [nw, setNw] = useState<NetWorth | null>(null);
  const [loading, setLoading] = useState(true);
  const pcfg = usePeriodCfg();

  const load = useCallback(async () => {
    if (!pcfg) return;
    const { start, end } = getRange(period, custom, new Date(), pcfg);
    try {
      const [d, n] = await Promise.all([
        api<DashboardSummary>("/api/dashboard", { query: { start: start.toISOString(), end: end.toISOString(), tz: deviceTimeZone() } }),
        api<NetWorth>("/api/net-worth").catch(() => null), // kegagalan angka tambahan tidak boleh memblokir dashboard
      ]);
      setData(d); setNw(n);
    } catch (error) {
      toast.error(friendlyError(error));
    }
    setLoading(false);
  }, [period, custom, pcfg]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);
  useDataChanged(load);

  const periodLabel = period === "custom" ? t("period.selected") : t(periodLabelKey(period, pcfg)).toLowerCase();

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
                  period === p ? "bg-brand-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700",
                )}
              >
                {t(periodLabelKey(p, pcfg))}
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

      <Checklist onAdd={() => quickAdd()} />

      {loading || !data ? <DashboardSkeleton /> : <Content data={data} nw={nw} periodLabel={periodLabel} onAdd={() => quickAdd()} />}
    </div>
  );
}

function Content({ data, nw, periodLabel, onAdd }: { data: DashboardSummary; nw: NetWorth | null; periodLabel: string; onAdd: () => void }) {
  const t = useT();
  const tracking = useTracking();
  const quickAdd = useQuickAdd();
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

  if (tracking === undefined) return <DashboardSkeleton />; // tunggu tata letak agar tidak berkedip dari urutan bawaan

  const blocks: Record<WidgetId, React.ReactNode> = {
    networth: (
      <section className="rounded-3xl bg-brand-700 p-5 text-white shadow-card sm:p-7" data-testid="net-worth">
        <p className="text-sm text-brand-100">{t("dash.netWorth")}</p>
        <p className="tabular mt-1 text-4xl font-semibold tracking-tight sm:text-5xl"><Money value={nw ? nw.net_worth : data.total_balance} /></p>
        {nw && (
          <p className="tabular mt-1.5 text-sm text-brand-100">
            {t("dash.assets")} {formatRupiah(nw.assets.total)} · {t("dash.liabilities")} {formatRupiah(nw.liabilities.total)}
          </p>
        )}
        <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Flow icon={ArrowDownLeft} label={t("common.income")} value={`+${formatRupiah(data.income)}`} />
          <Flow icon={ArrowUpRight} label={t("common.expense")} value={`−${formatRupiah(data.expense)}`} />
          <Flow icon={Scale} label={t("dash.net", { period: periodLabel }).replace(/:$/, "")} value={`${data.net >= 0 ? "+" : "−"}${formatRupiah(Math.abs(data.net))}`} wide />
        </dl>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <QuickAction icon={Minus} label={t("dash.quickExpense")} onClick={() => quickAdd("expense")} />
          <QuickAction icon={Plus} label={t("dash.quickIncome")} onClick={() => quickAdd("income")} />
          <QuickAction icon={ArrowLeftRight} label={t("dash.quickTransfer")} onClick={() => quickAdd("transfer")} />
        </div>
      </section>
    ),
    position: (
      <section className="rounded-3xl border border-slate-200/70 bg-white px-5 dark:border-slate-800 dark:bg-slate-900" aria-label={t("dash.position")}>
          <h2 className="pt-4 text-sm font-semibold">{t("dash.position")}</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            <Row icon={Wallet} label={t("dash.balance")} value={formatRupiah(data.total_balance)} href="/rekening" />
            <Row icon={Scale} label={t("dash.receivable")} value={formatRupiah(data.debt_receivable)} tone="income" href="/utang-piutang" />
            <Row icon={HandCoins} label={t("dash.debt")} value={formatRupiah(data.debt_payable)} tone="expense" href="/utang-piutang" />
            <Row icon={PiggyBank} label={t("dash.saved")} value={formatRupiah(data.savings_total)} href="/tabungan" note={t("dash.savedNote")} />
            <Row icon={Receipt} label={t("dash.unpaid")} value={formatRupiah(data.unpaid_bills)} tone="warning" href="/tagihan"
              note={data.unpaid_bills_count ? t("dash.unpaidSub", { n: data.unpaid_bills_count }) : t("dash.none")} />
          </ul>
        </section>
    ),
    cashflow: (
        <Card className="h-full">
          <CardTitle>{t("dash.chart")}</CardTitle>
          {series.length === 0 ? (
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title={t("dash.noTxPeriod")} />
          ) : (
            <div className="h-60 sm:h-72">
              <IncomeExpenseBar data={series} incomeName={t("common.income")} expenseName={t("common.expense")} />
            </div>
          )}
        </Card>
    ),
    by_category: (
        <Card className="h-full">
          <CardTitle>{t("dash.byCat")}</CardTitle>
          {data.by_category.length === 0 ? (
            <EmptyState icon={<Receipt className="h-5 w-5" />} title={t("dash.noExpense")} />
          ) : (
            <>
              <div className="relative mx-auto h-44 w-44">
                <CategoryDonut data={data.by_category.map((c) => ({ name: c.name, total: Number(c.total), color: c.color }))} />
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
    ),
    monthly: (
        <Card className="h-full">
          <CardTitle>{t("dash.compare")}</CardTitle>
          <div className="h-52">
            <IncomeExpenseBar data={monthly} incomeName={t("common.income")} expenseName={t("common.expense")} barSize={18} />
          </div>
        </Card>
    ),
    recent: (
        <Card className="h-full">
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
    ),
  };
  const SPAN: Record<WidgetId, string> = { networth: "lg:col-span-10", position: "lg:col-span-10", cashflow: "lg:col-span-6", by_category: "lg:col-span-4", monthly: "lg:col-span-5", recent: "lg:col-span-5" };
  const shown = resolveWidgets(tracking?.tracking_mode ?? "advanced", tracking?.dashboard_widgets).filter((w) => w.visible);

  return (
    <>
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-10" data-testid="dash-widgets">
        {shown.map((w) => <div key={w.id} data-widget={w.id} className={cn("min-w-0", SPAN[w.id])}>{blocks[w.id]}</div>)}
      </div>
    </>
  );
}

function Flow({ icon: Icon, label, value, wide }: { icon: typeof Wallet; label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn("min-w-0 rounded-2xl bg-white/10 px-3 py-2.5", wide && "col-span-2 sm:col-span-1")}>
      <dt className="flex items-center gap-1.5 text-xs text-brand-100"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> {label}</dt>
      <dd className="tabular mt-0.5 break-words text-base font-semibold">{value}</dd>
    </div>
  );
}

function QuickAction({ icon: Icon, label, onClick }: { icon: typeof Wallet; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-2 py-2.5 text-xs font-semibold text-brand-800 transition hover:bg-brand-50 sm:flex-row sm:gap-2 sm:text-sm">
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

function Row({ icon: Icon, label, value, tone, href, note }: {
  icon: typeof Wallet; label: string; value: string; tone?: "income" | "expense" | "warning"; href: string; note?: string;
}) {
  const color = tone === "income" ? "text-income dark:text-income-dark" : tone === "expense" ? "text-expense dark:text-expense-dark" : tone === "warning" ? "text-warning dark:text-warning-dark" : "";
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-3 hover:text-brand-700 dark:hover:text-brand-400">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-200"><Icon className="h-4 w-4" aria-hidden /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm">{label}</span>{note && <span className="block truncate text-[11px] text-slate-500">{note}</span>}</span>
        <span className={cn("tabular text-sm font-semibold", color)}>{value}</span>
      </Link>
    </li>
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
