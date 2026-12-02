"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, SearchX, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useQuickAdd } from "@/components/app-shell";
import { IconBadge } from "@/components/category-icon";
import { TxDetailModal } from "@/components/tx-detail-modal";
import { TransactionModal } from "@/components/transaction-modal";
import { TxLeadIcon } from "@/components/tx-row";
import { Button, Card, EmptyState, Input, Select, Skeleton } from "@/components/ui";
import { useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { getRange, PERIOD_LABELS, toDateInput, type PeriodKey } from "@/lib/periods";
import { getSupabase } from "@/lib/supabase/client";
import { KIND_LABEL, KIND_SIGN, type AccountBalance, type Category, type TxDetail, type TxKind } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const PAGE = 40;
type KindFilter = "all" | "income" | "expense" | "transfer" | "debt";
const KIND_FILTERS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "Semua" }, { key: "income", label: "Pemasukan" }, { key: "expense", label: "Pengeluaran" },
  { key: "transfer", label: "Transfer" }, { key: "debt", label: "Utang" },
];
const PERIODS: (PeriodKey | "all")[] = ["all", "today", "week", "month", "year", "custom"];

const amountColor = (k: TxKind) =>
  k === "income" ? "text-income dark:text-income-dark"
  : k === "expense" ? "text-expense dark:text-expense-dark"
  : k.startsWith("transfer") ? "text-transfer dark:text-transfer-dark" : "";

export function TransactionsView() {
  const quickAdd = useQuickAdd();
  const [kind, setKind] = useState<KindFilter>("all");
  const [period, setPeriod] = useState<PeriodKey | "all">("month");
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
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const supabase = getSupabase();
    Promise.all([
      supabase.from("account_balances").select("*").order("sort_order"),
      supabase.from("categories").select("*").order("kind").order("sort_order"),
    ]).then(([a, c]) => {
      setAccounts((a.data ?? []) as AccountBalance[]);
      setCategories((c.data ?? []) as Category[]);
    });
  }, []);

  const fetchPage = useCallback(async (offset: number) => {
    let q = getSupabase().from("transaction_details").select("*", { count: "exact" });
    if (kind === "income") q = q.eq("kind", "income");
    else if (kind === "expense") q = q.eq("kind", "expense");
    else if (kind === "transfer") q = q.in("kind", ["transfer_in", "transfer_out"]);
    else if (kind === "debt") q = q.in("kind", ["debt_in", "debt_out", "debt_repay", "debt_collect"]);
    if (accountId) q = q.eq("account_id", accountId);
    if (categoryId) q = q.eq("category_id", categoryId);
    if (period !== "all") {
      const { start, end } = getRange(period, custom);
      q = q.gte("occurred_at", start.toISOString()).lt("occurred_at", end.toISOString());
    }
    if (debounced) {
      const s = debounced.replace(/[,()%*]/g, " ");
      q = q.or(`description.ilike.%${s}%,merchant.ilike.%${s}%,note.ilike.%${s}%`);
    }
    return q.order("occurred_at", { ascending: false }).order("id").range(offset, offset + PAGE - 1);
  }, [kind, period, custom, accountId, categoryId, debounced]);

  const reload = useCallback(async () => {
    const id = ++reqId.current;
    const { data, count, error } = await fetchPage(0);
    if (id !== reqId.current) return; // respons usang
    if (error) toast.error(friendlyError(error));
    else { setRows((data ?? []) as TxDetail[]); setTotal(count ?? 0); }
    setLoading(false);
  }, [fetchPage]);

  useEffect(() => { setLoading(true); reload(); }, [reload]);
  useDataChanged(reload);

  async function loadMore() {
    setLoadingMore(true);
    const { data, error } = await fetchPage(rows.length);
    setLoadingMore(false);
    if (error) return toast.error(friendlyError(error));
    setRows((r) => [...r, ...((data ?? []) as TxDetail[])]);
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
      <h1 className="text-xl font-bold">Transaksi</h1>

      <Card className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari keterangan, toko, catatan…" className="pl-10" aria-label="Cari transaksi" />
        </div>

        <Chips items={KIND_FILTERS.map((k) => ({ key: k.key, label: k.label }))} value={kind} onChange={(k) => { setKind(k as KindFilter); setCategoryId(""); }} />
        <Chips items={PERIODS.map((p) => ({ key: p, label: p === "all" ? "Semua waktu" : PERIOD_LABELS[p] }))} value={period} onChange={(p) => setPeriod(p as PeriodKey | "all")} />

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="w-auto" aria-label="Dari tanggal" />
            <span className="text-slate-400">–</span>
            <Input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="w-auto" aria-label="Sampai tanggal" />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Filter rekening">
            <option value="">Semua rekening</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{kind === "all" ? ` (${c.kind === "income" ? "masuk" : "keluar"})` : ""}</option>)}
          </Select>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : rows.length === 0 ? (
        <Card>
          {debounced || accountId || categoryId || kind !== "all" || period !== "all" ? (
            <EmptyState icon={<SearchX className="h-6 w-6" />} title="Tidak ada transaksi yang cocok" description="Coba ubah filter atau kata pencarian." />
          ) : (
            <EmptyState icon={<Wallet className="h-6 w-6" />} title="Belum ada transaksi" description="Catat transaksi pertama Anda." action={<Button onClick={() => quickAdd()}>Catat transaksi</Button>} />
          )}
        </Card>
      ) : (
        <>
          <p className="text-xs text-slate-500">{total} transaksi</p>

          {/* HP: daftar per hari */}
          <div className="space-y-4 sm:hidden">
            {groups.map((g) => (
              <section key={g.day}>
                <h3 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {formatDate(g.items[0].occurred_at, { weekday: "long", day: "numeric", month: "long" })}
                </h3>
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white px-3 shadow-card dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                  {g.items.map((tx) => (
                    <li key={tx.id}>
                      <button onClick={() => setSelected(tx)} className="flex w-full items-center gap-3 py-3 text-left">
                        <TxLeadIcon tx={tx} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{tx.description || tx.category_name || KIND_LABEL[tx.kind]}</p>
                          <p className="truncate text-xs text-slate-500">{tx.category_name ?? KIND_LABEL[tx.kind]} · {tx.account_name}</p>
                        </div>
                        <p className={cn("tabular shrink-0 text-sm font-semibold", amountColor(tx.kind))}>
                          {KIND_SIGN[tx.kind] > 0 ? "+" : "−"}{formatRupiah(tx.amount)}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* Tablet & desktop: tabel */}
          <Card className="hidden overflow-x-auto p-0 sm:block sm:p-0">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Keterangan</th>
                  <th className="hidden px-4 py-3 font-semibold lg:table-cell">Kategori</th>
                  <th className="px-4 py-3 font-semibold">Rekening</th>
                  <th className="px-4 py-3 text-right font-semibold">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((tx) => (
                  <tr key={tx.id} onClick={() => setSelected(tx)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDateTime(tx.occurred_at)}</td>
                    <td className="max-w-[16rem] px-4 py-3">
                      <p className="truncate font-medium">{tx.description || tx.category_name || KIND_LABEL[tx.kind]}</p>
                      {tx.merchant && <p className="truncate text-xs text-slate-500">{tx.merchant}</p>}
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      {tx.category_name ? (
                        <span className="inline-flex items-center gap-2"><IconBadge icon={tx.category_icon} color={tx.category_color} size="sm" />{tx.category_name}</span>
                      ) : <span className="text-slate-500">{KIND_LABEL[tx.kind]}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">{tx.account_name}</td>
                    <td className={cn("tabular whitespace-nowrap px-4 py-3 text-right font-semibold", amountColor(tx.kind))}>
                      {KIND_SIGN[tx.kind] > 0 ? "+" : "−"}{formatRupiah(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {rows.length < total && (
            <Button variant="secondary" className="w-full" onClick={loadMore} loading={loadingMore}>
              Muat lebih banyak ({total - rows.length} lagi)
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
            className={cn(
              "h-9 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition",
              value === i.key ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300",
            )}
          >
            {i.label}
          </button>
        ))}
      </div>
    </div>
  );
}
