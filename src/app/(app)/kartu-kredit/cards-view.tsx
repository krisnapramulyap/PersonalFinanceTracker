"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { cardSummary, type CardSummary } from "@/lib/card-cycle";
import { useDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import type { AccountBalance } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

interface Row { acc: AccountBalance; limit: number | null; sum: CardSummary | null; status: string | null }

/** Ringkasan semua kartu kredit: pemakaian limit, sisa limit, tagihan & jatuh tempo berikutnya. Hanya informasi; tidak mengubah saldo. */
export function CardsView() {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(async () => {
    try {
      const { accounts } = await api<{ accounts: AccountBalance[] }>("/api/ref");
      const today = toDateInput(new Date());
      setRows(await Promise.all(accounts.filter((a) => a.type === "credit").map(async (acc) => {
        const { card } = await api<{ card: { credit_limit: number | null; statement_day: number | null; due_day: number | null; status: string } | null }>(`/api/accounts/${acc.id}/card`);
        const limit = card?.credit_limit != null ? Number(card.credit_limit) : null;
        return { acc, limit, status: card?.status ?? null, sum: card ? cardSummary({ limit, balance: Number(acc.balance), statementDay: card.statement_day, dueDay: card.due_day }, today) : null };
      })));
    } catch (e) { toast.error(friendlyError(e)); setRows([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  const used = (rows ?? []).reduce((s, r) => s + (r.sum?.used ?? 0), 0);
  const limit = (rows ?? []).reduce((s, r) => s + (r.limit ?? 0), 0);
  const upcoming = (rows ?? []).filter((r) => r.sum?.nextDue).sort((a, b) => a.sum!.nextDue!.localeCompare(b.sum!.nextDue!))[0];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">{t("cards.title")}</h1>
        <p className="text-sm text-slate-500">{t("cards.desc")}</p>
      </div>
      {rows === null ? <Skeleton className="h-48" /> : rows.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-5 w-5" />} title={t("cards.empty")} description={t("cards.emptyHint")} action={<Link href="/rekening" className="text-sm font-semibold text-brand-700 underline dark:text-brand-300">{t("cards.toAccounts")}</Link>} />
      ) : (
        <>
          <section data-testid="cards-total" className="grid grid-cols-2 gap-3 border-b border-slate-200/70 pb-4 text-sm dark:border-slate-800">
            <div><p className="text-xs text-slate-500">{t("cards.totalUsed")}</p><p className="tabular text-lg font-bold">{formatRupiah(used)}</p></div>
            <div><p className="text-xs text-slate-500">{t("cards.totalLimit")}</p><p className="tabular text-lg font-bold">{limit > 0 ? formatRupiah(limit) : "—"}</p></div>
            {upcoming && <p className="col-span-2 text-xs text-slate-600 dark:text-slate-300">{t("cards.nextDue", { name: upcoming.acc.name, date: formatDate(upcoming.sum!.nextDue!) })}</p>}
          </section>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800" data-testid="cards-list">
            {rows.map(({ acc, sum, limit: lim }) => {
              const pct = sum?.utilizationPct ?? null;
              return (
                <li key={acc.id}>
                  <Link href={`/rekening/${acc.id}`} className="block space-y-2 py-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium">{acc.name}</span>
                      <span className="tabular text-sm font-semibold">{formatRupiah(sum?.used ?? 0)}</span>
                    </div>
                    {pct !== null ? (
                      <>
                        <div role="progressbar" aria-label={acc.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div className={cn("h-full rounded-full", pct >= 90 ? "bg-expense dark:bg-expense-dark" : pct >= 70 ? "bg-amber-500" : "bg-brand-600")} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{t("card.util", { pct: String(pct), limit: formatRupiah(lim ?? 0) })} · {t("card.available", { amt: formatRupiah(sum?.available ?? 0) })}</p>
                      </>
                    ) : <p className="text-xs text-slate-600 dark:text-slate-400">{sum ? t("cards.noLimit") : t("cards.noDetail")}</p>}
                    {sum?.nextDue && <p className="text-xs text-slate-600 dark:text-slate-400">{t("card.nextDue")}: {formatDate(sum.nextDue)}{sum.daysToDue != null ? ` · ${t("card.inDays", { n: sum.daysToDue })}` : ""}</p>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
