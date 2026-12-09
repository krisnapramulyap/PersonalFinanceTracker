import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, HandCoins } from "lucide-react";
import { IconBadge } from "@/components/category-icon";
import { useT } from "@/i18n/provider";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { formatForeign } from "@/lib/currency";
import { KIND_LABEL, KIND_SIGN, type RecentTx, type TxKind } from "@/lib/types";
import { cn } from "@/lib/utils";

export const AMOUNT_COLOR: Record<TxKind, string> = {
  income: "text-income dark:text-income-dark",
  expense: "text-expense dark:text-expense-dark",
  transfer_in: "text-transfer dark:text-transfer-dark",
  transfer_out: "text-transfer dark:text-transfer-dark",
  debt_in: "text-slate-700 dark:text-slate-200",
  debt_out: "text-slate-700 dark:text-slate-200",
  debt_repay: "text-slate-700 dark:text-slate-200",
  debt_collect: "text-slate-700 dark:text-slate-200",
};

export function TxLeadIcon({ tx }: { tx: Pick<RecentTx, "kind" | "category_icon" | "category_color"> }) {
  if (tx.kind === "income" || tx.kind === "expense") return <IconBadge icon={tx.category_icon} color={tx.category_color} />;
  const isTransfer = tx.kind.startsWith("transfer");
  const Icon = isTransfer ? ArrowLeftRight : tx.kind === "debt_in" || tx.kind === "debt_collect" ? ArrowDownLeft : tx.kind === "debt_out" ? ArrowUpRight : HandCoins;
  return (
    <span className={cn("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
      isTransfer ? "bg-transfer-soft text-transfer dark:bg-blue-950/50 dark:text-transfer-dark" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>
      <Icon className="h-5 w-5" />
    </span>
  );
}

/** Satu baris transaksi — dipakai sebagai daftar di HP dan di dashboard. */
export function TxRow({ tx }: { tx: RecentTx }) {
  const t = useT();
  const sign = KIND_SIGN[tx.kind] > 0 ? "+" : "−";
  return (
    <li className="flex items-center gap-3 py-3">
      <TxLeadIcon tx={tx} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{tx.description || tx.category_name || t(KIND_LABEL[tx.kind])}</p>
        <p className="truncate text-xs text-slate-500">
          {tx.category_name ?? t(KIND_LABEL[tx.kind])} · {tx.account_name} · {formatDateTime(tx.occurred_at)}{tx.created_by_name ? ` · ${t("hh.by", { name: tx.created_by_name })}` : ""}
        </p>
      </div>
      <div className="shrink-0 text-right">
        {tx.fx_currency && tx.fx_amount != null ? (
          <>
            <p className={cn("tabular text-sm font-semibold", AMOUNT_COLOR[tx.kind])} data-testid="tx-fx">{sign}{formatForeign(tx.fx_amount, tx.fx_currency)}</p>
            <p className="tabular text-xs text-slate-500">≈ {formatRupiah(tx.amount)}</p>
          </>
        ) : (
          <p className={cn("tabular text-sm font-semibold", AMOUNT_COLOR[tx.kind])}>{sign}{formatRupiah(tx.amount)}</p>
        )}
      </div>
    </li>
  );
}
