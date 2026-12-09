"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { cn, friendlyError } from "@/lib/utils";

interface Statement {
  start: string; end: string; due: string | null; open: boolean;
  opening_balance: number; closing_balance: number; purchases: number; payments: number; other: number;
  statement_amount: number; paid_after_statement: number; settled: boolean | null;
}
interface Resp { configured: boolean; statements: Statement[] }

/** Riwayat tagihan per siklus (diturunkan dari transaksi). Hanya informasi; tidak mengubah saldo. */
export function CardStatements({ accountId }: { accountId: string }) {
  const t = useT();
  const [data, setData] = useState<Resp | null>(null);
  const load = useCallback(async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
    try { setData(await api<Resp>(`/api/accounts/${accountId}/statements?count=6&tz=${encodeURIComponent(tz)}`)); } catch (e) { toast.error(friendlyError(e)); }
  }, [accountId]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);
  if (!data?.configured) return null;

  return (
    <section data-testid="card-statements" className="space-y-2 border-b border-slate-200/70 pb-5 dark:border-slate-800">
      <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">{t("card.st.title")}</h2>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {data.statements.map((s) => (
          <li key={s.start} data-testid="card-statement" className="py-3 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{formatDate(s.start)} – {formatDate(s.end)}{s.open ? <span className="ml-2 text-xs font-normal text-slate-500">{t("card.st.open")}</span> : null}</p>
              <p className="tabular font-semibold" data-testid="statement-amount">{formatRupiah(s.open ? Math.max(0, -s.closing_balance) : s.statement_amount)}</p>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {t("card.st.purchases", { amt: formatRupiah(s.purchases) })} · {t("card.st.payments", { amt: formatRupiah(s.payments) })}
              {s.due ? ` · ${t("card.st.due", { date: formatDate(s.due) })}` : ""}
            </p>
            {s.settled !== null && (
              <p className={cn("mt-0.5 text-xs", s.settled ? "text-income dark:text-income-dark" : "text-warning")} data-testid="statement-status">
                {s.settled ? t("card.st.settled") : t("card.st.unsettled", { amt: formatRupiah(s.paid_after_statement) })}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">{t("card.st.note")}</p>
    </section>
  );
}
