"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeftRight, ChevronRight, Plus, Wallet } from "lucide-react";
import { AccountForm, ACCOUNT_TYPE_LABEL } from "@/components/account-form";
import { ACCOUNT_TYPE_ICON, IconBadge } from "@/components/category-icon";
import { useRef2 } from "@/components/forms";
import { TransferModal } from "@/components/transfer-modal";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { formatRupiah } from "@/lib/format";
import { formatForeign } from "@/lib/currency";
import type { AccountBalance } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AccountsView() {
  const t = useT();
  const { accounts, pockets, ready, reload } = useRef2(true);
  const [editing, setEditing] = useState<Partial<AccountBalance> | null>(null);
  const [transfer, setTransfer] = useState(false);

  const active = accounts.filter((a) => a.is_active);
  const inactive = accounts.filter((a) => !a.is_active);
  const total = active.reduce((s, a) => s + Number(a.balance), 0);
  // Pocket = pembagian saldo yang sama (bukan aset tambahan): alokasi = saldo - belum dialokasikan, hanya rekening ber-Pocket
  const withPockets = active.filter((a) => a.type !== "credit" && Number(a.pocket_count) > 0);
  const allocated = withPockets.reduce((s, a) => s + (Number(a.balance) - Number(a.unallocated)), 0);
  const pocketBase = withPockets.reduce((s, a) => s + Number(a.balance), 0);
  const unallocated = withPockets.reduce((s, a) => s + Number(a.unallocated), 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("acc.title")}</h1>
        <Button variant="secondary" onClick={() => setTransfer(true)} disabled={active.length < 2}><ArrowLeftRight className="h-4 w-4" /> {t("common.transfer")}</Button>
        <Button onClick={() => setEditing({ type: "bank" })}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>

      <section className="rounded-2xl border border-slate-200/70 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" data-testid="acc-total">
        <p className="text-sm text-slate-500">{t("acc.total", { n: active.length })}</p>
        <p className="tabular mt-1 text-3xl font-semibold tracking-tight">{formatRupiah(total)}</p>
        {withPockets.length > 0 && (
          <div className="mt-4" data-testid="acc-pocket-split">
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t("acc.splitAria", { alloc: formatRupiah(allocated), free: formatRupiah(unallocated) })}>
              <div className="h-full bg-brand-600" style={{ width: `${pocketBase > 0 ? Math.min(100, Math.max(0, (allocated / pocketBase) * 100)) : 0}%` }} />
            </div>
            <dl className="tabular mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs text-slate-500">
              <div className="flex gap-1.5"><dt>{t("acc.allocated")}</dt><dd className="font-semibold text-slate-900 dark:text-slate-100">{formatRupiah(allocated)}</dd></div>
              <div className="flex gap-1.5"><dt>{t("acc.unallocated")}</dt><dd className="font-semibold text-slate-900 dark:text-slate-100">{formatRupiah(unallocated)}</dd></div>
            </dl>
            <p className="mt-2 text-[11px] text-slate-500">{t("acc.pocketNote")}</p>
          </div>
        )}
      </section>

      {!ready ? <Skeleton className="h-48" /> : accounts.length === 0 ? (
        <Card><EmptyState icon={<Wallet className="h-6 w-6" />} title={t("acc.empty")} description={t("acc.emptyDesc")} /></Card>
      ) : (
        <>
          <AccountList items={active} />
          {inactive.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("acc.inactive")}</h2>
              <AccountList items={inactive} muted />
            </section>
          )}
        </>
      )}

      <AccountForm value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      <TransferModal open={transfer} onClose={() => setTransfer(false)} accounts={active} pockets={pockets} onDone={reload} />
    </div>
  );
}

function AccountList({ items, muted }: { items: AccountBalance[]; muted?: boolean }) {
  const t = useT();
  return (
    <Card className="p-0 sm:p-0">
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((a) => (
          <li key={a.id}>
            <Link href={`/rekening/${a.id}`} className={cn("flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50", muted && "opacity-60")}>
              <IconBadge icon={ACCOUNT_TYPE_ICON[a.type]} color={a.color} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{a.name}</p>
                <p className="text-xs text-slate-500">{t(ACCOUNT_TYPE_LABEL[a.type])} · {t("acc.txCount", { n: a.tx_count })}</p>
                {a.type !== "credit" && (
                  <>
                    {/* Hanya rekening yang punya Pocket menampilkan baris alokasi; sisanya bersih tanpa "Belum ada Pocket" berulang. */}
                    {Number(a.pocket_count) > 0 && (
                      <p className="mt-0.5 text-xs text-slate-500" data-testid="acc-alloc-line">
                        {t("pk.row", { n: a.pocket_count, amt: formatRupiah(a.unallocated) })} · {t("pk.pct", { pct: Math.round(Number(a.allocated_pct)) })}
                      </p>
                    )}
                    {Number(a.overallocated) > 0 && (
                      <p className="mt-0.5 text-xs font-semibold text-orange-700 dark:text-orange-300">{t("pk.overBadge", { amt: formatRupiah(a.overallocated) })}</p>
                    )}
                  </>
                )}
              </div>
              <div className="shrink-0 text-right">
                {a.currency && a.balance_native != null ? (
                  <>
                    <p className={cn("tabular text-sm font-semibold", Number(a.balance_native) < 0 && "text-expense dark:text-expense-dark")} data-testid="acc-native">{formatForeign(a.balance_native, a.currency)}</p>
                    <p className="tabular text-xs text-slate-500">≈ {formatRupiah(a.balance)}</p>
                  </>
                ) : (
                  <p className={cn("tabular text-sm font-semibold", Number(a.balance) < 0 && "text-expense dark:text-expense-dark")}>{formatRupiah(a.balance)}</p>
                )}
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
