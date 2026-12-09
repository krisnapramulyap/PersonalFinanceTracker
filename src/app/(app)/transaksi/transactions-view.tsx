"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, SearchX, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useQuickAdd } from "@/components/quick-add";
import { IconBadge } from "@/components/category-icon";
import { TxDetailModal } from "@/components/tx-detail-modal";
import { TransactionModal } from "@/components/transaction-modal";
import { AMOUNT_COLOR, TxLeadIcon } from "@/components/tx-row";
import { Button, Card, EmptyState, Input, Select, Skeleton } from "@/components/ui";
import { useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { formatForeign } from "@/lib/currency";
import { usePeriodCfg } from "@/lib/period-prefs";
import { getRange, periodLabelKey, toDateInput, type PeriodKey } from "@/lib/periods";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { KIND_LABEL, KIND_SIGN, type AccountBalance, type Category, type TxDetail, type TxKind } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const PAGE = 40;
type KindFilter = "all" | "income" | "expense" | "transfer" | "debt";
const KIND_FILTERS: { key: KindFilter; label: MsgKey }[] = [
  { key: "all", label: "common.all" }, { key: "income", label: "common.income" }, { key: "expense", label: "common.expense" },
  { key: "transfer", label: "common.transfer" }, { key: "debt", label: "tx.f.debt" },
];
const PERIODS: (PeriodKey | "all")[] = ["all", "today", "week", "month", "year", "custom"];

const amountColor = (k: TxKind) => AMOUNT_COLOR[k];

export function TransactionsView() {
  const t = useT();
  const quickAdd = useQuickAdd();
  const [kind, setKind] = useState<KindFilter>("all");
  const [period, setPeriod] = useState<PeriodKey | "all">("month");
  const pcfg = usePeriodCfg();
  const [custom, setCustom] = useState({ from: toDateInput(new Date()), to: toDateInput(new Date()) });
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  const [rows, setRows] = useState<TxDetail[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selected, setSelected] = useState<TxDetail | null>(null);
  const [editing, setEditing] = useState<TxDetail | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    const h = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(h);
  }, [search]);

  useEffect(() => {
    api<{ accounts: AccountBalance[]; categories: Category[] }>("/api/ref", { query: { all: 1 } })
      .then((d) => { setAccounts(d.accounts); setCategories(d.categories); })
      .catch(() => {});
  }, []);

  const fetchPage = useCallback((offset: number) => {
    const range = period !== "all" ? getRange(period, custom, new Date(), pcfg) : null;
    return api<{ rows: TxDetail[]; total: number }>("/api/transactions", {
      query: {
        kind, account: accountId, category: categoryId, q: debounced, offset, limit: PAGE,
        from: range?.start.toISOString(), to: range?.end.toISOString(),
      },
    });
  }, [kind, period, custom, accountId, categoryId, debounced, pcfg]);

  const reload = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const r = await fetchPage(0);
      if (id !== reqId.current) return; // respons usang
      setRows(r.rows);
      setTotal(r.total);
    } catch (error) {
      if (id === reqId.current) toast.error(friendlyError(error));
    }
    if (id === reqId.current) setLoading(false);
  }, [fetchPage]);

  useEffect(() => { if (!pcfg) return; setLoading(true); reload(); }, [reload, pcfg]);
  useDataChanged(reload);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await fetchPage(rows.length);
      setRows((cur) => [...cur, ...r.rows]);
    } catch (error) {
      toast.error(friendlyError(error));
    }
    setLoadingMore(false);
  }

  const catOptions = categories.filter((c) => kind === "all" || kind === "transfer" || kind === "debt" ? true : c.kind === kind);

  // kelompokkan per hari untuk tampilan HP
  const groups: { day: string; items: TxDetail[] }[] = [];
  for (const r of rows) {
    const day = toDateInput(new Date(r.occurred_at));
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(r);
    else groups.push({ day, items: [r] });
  }

  return (
    <div className="min-w-0 space-y-4">
      <h1 className="text-xl font-bold">{t("tx.title")}</h1>

      <section data-testid="tx-filters" aria-label={t("tx.filters")} className="space-y-3 border-b border-slate-200/70 pb-4 dark:border-slate-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("tx.searchPh")} className="pl-10" aria-label={t("tx.searchAria")} />
        </div>

        <Chips items={KIND_FILTERS.map((k) => ({ key: k.key, label: t(k.label) }))} value={kind} onChange={(k) => { setKind(k as KindFilter); setCategoryId(""); }} />
        <Chips items={PERIODS.map((p) => ({ key: p, label: p === "all" ? t("period.all") : t(periodLabelKey(p, pcfg)) }))} value={period} onChange={(p) => setPeriod(p as PeriodKey | "all")} />

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="w-auto" aria-label={t("tx.from")} />
            <span className="text-slate-400">–</span>
            <Input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="w-auto" aria-label={t("tx.to")} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label={t("tx.filterAccount")}>
            <option value="">{t("tx.allAccounts")}</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t("tx.filterCategory")}>
            <option value="">{t("tx.allCategories")}</option>
            {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{kind === "all" ? ` (${c.kind === "income" ? t("tx.in") : t("tx.out")})` : ""}</option>)}
          </Select>
        </div>
      </section>

      {loading ? (
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : rows.length === 0 ? (
        <Card>
          {debounced || accountId || categoryId || kind !== "all" || period !== "all" ? (
            <EmptyState icon={<SearchX className="h-6 w-6" />} title={t("tx.noMatch")} description={t("tx.noMatchDesc")} />
          ) : (
            <EmptyState icon={<Wallet className="h-6 w-6" />} title={t("tx.empty")} description={t("tx.emptyDesc")} action={<Button onClick={() => quickAdd()}>{t("tx.record")}</Button>} />
          )}
        </Card>
      ) : (
        <>
          <p data-testid="tx-count" className="tabular text-xs text-slate-500" aria-live="polite">{t("tx.count", { n: total })}</p>

          {/* HP: daftar per hari */}
          <div data-testid="tx-list" className="space-y-5 sm:hidden">
            {groups.map((g) => (
              <section key={g.day}>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {formatDate(g.items[0].occurred_at, { weekday: "long", day: "numeric", month: "long" })}
                </h3>
                <ul className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
                  {g.items.map((tx) => (
                    <li key={tx.id}>
                      <button onClick={() => setSelected(tx)} className="flex w-full items-center gap-3 py-3 text-left">
                        <TxLeadIcon tx={tx} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{tx.description || tx.category_name || t(KIND_LABEL[tx.kind])}</p>
                          <p className="truncate text-xs text-slate-500">{tx.category_name ?? t(KIND_LABEL[tx.kind])} · {tx.account_name}{tx.created_by_name ? ` · ${t("hh.by", { name: tx.created_by_name })}` : ""}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={cn("tabular text-sm font-semibold", amountColor(tx.kind))} data-testid={tx.fx_currency ? "tx-fx" : undefined}>
                            {KIND_SIGN[tx.kind] > 0 ? "+" : "−"}{tx.fx_currency && tx.fx_amount != null ? formatForeign(tx.fx_amount, tx.fx_currency) : formatRupiah(tx.amount)}
                          </p>
                          {tx.fx_currency && tx.fx_amount != null && <p className="tabular text-xs text-slate-500">≈ {formatRupiah(tx.amount)}</p>}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* Tablet & desktop: tabel */}
          <div data-testid="tx-table" className="hidden overflow-x-auto rounded-xl border border-slate-200/70 sm:block dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t("tx.col.date")}</th>
                  <th className="px-4 py-3 font-semibold">{t("tx.col.desc")}</th>
                  <th className="hidden px-4 py-3 font-semibold lg:table-cell">{t("tx.col.cat")}</th>
                  <th className="px-4 py-3 font-semibold">{t("tx.col.acct")}</th>
                  <th className="px-4 py-3 text-right font-semibold">{t("tx.col.amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((tx) => (
                  <tr key={tx.id} onClick={() => setSelected(tx)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDateTime(tx.occurred_at)}</td>
                    <td className="max-w-[16rem] px-4 py-3">
                      <p className="truncate font-medium">{tx.description || tx.category_name || t(KIND_LABEL[tx.kind])}</p>
                      {tx.merchant && <p className="truncate text-xs text-slate-500">{tx.merchant}</p>}
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      {tx.category_name ? (
                        <span className="inline-flex items-center gap-2"><IconBadge icon={tx.category_icon} color={tx.category_color} size="sm" />{tx.category_name}</span>
                      ) : <span className="text-slate-500">{t(KIND_LABEL[tx.kind])}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">{tx.account_name}{tx.created_by_name && <span className="block text-xs text-slate-500">{t("hh.by", { name: tx.created_by_name })}</span>}</td>
                    <td className={cn("tabular whitespace-nowrap px-4 py-3 text-right font-semibold", amountColor(tx.kind))} data-testid={tx.fx_currency ? "tx-fx-cell" : undefined}>
                      {KIND_SIGN[tx.kind] > 0 ? "+" : "−"}{tx.fx_currency && tx.fx_amount != null ? formatForeign(tx.fx_amount, tx.fx_currency) : formatRupiah(tx.amount)}
                      {tx.fx_currency && tx.fx_amount != null && <span className="block text-xs font-normal text-slate-500">≈ {formatRupiah(tx.amount)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rows.length < total && (
            <Button variant="secondary" className="w-full" onClick={loadMore} loading={loadingMore}>
              {t("tx.more", { n: total - rows.length })}
            </Button>
          )}
        </>
      )}

      <TxDetailModal tx={selected} onClose={() => setSelected(null)} onEdit={(tx) => { setSelected(null); setEditing(tx); }} />
      <TransactionModal open={!!editing} editTx={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function Chips<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
      <div className="flex w-max gap-1.5">
        {items.map((i) => (
          <button
            key={i.key}
            onClick={() => onChange(i.key)}
            aria-pressed={value === i.key}
            className={cn(
              "h-9 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition",
              value === i.key ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300",
            )}
          >
            {i.label}
          </button>
        ))}
      </div>
    </div>
  );
}
