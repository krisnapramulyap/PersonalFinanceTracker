"use client";
import { useEffect, useState } from "react";
import { TxRow } from "@/components/tx-row";
import { useT } from "@/i18n/provider";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { LAST_USER_KEY, snapGet, type Snap } from "@/lib/offline";
import type { DashboardSummary } from "@/lib/types";

/** Data terakhir yang berhasil dimuat (baca-saja), dari IndexedDB perangkat ini. Bukan kondisi terbaru. */
export function OfflineSnapshot() {
  const t = useT();
  const [snap, setSnap] = useState<{ d: Snap<DashboardSummary>; nw?: Snap<{ net_worth: number }> } | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setHidden(localStorage.getItem("sft-hide-amounts") === "1");
        const id = localStorage.getItem(LAST_USER_KEY);
        if (!id) return;
        const d = await snapGet<DashboardSummary>(id, "dashboard");
        if (!d || !alive) return;
        const nw = await snapGet<{ net_worth: number }>(id, "net-worth");
        if (alive) setSnap({ d, nw });
      } catch { /* tanpa cuplikan: hanya pesan offline */ }
    })();
    return () => { alive = false; };
  }, []);

  if (!snap) return null;
  const { d, nw } = snap;
  const money = (n: number) => (hidden ? "Rp•••" : formatRupiah(n));
  return (
    <section data-testid="offline-snapshot" className="mt-8 w-full max-w-md border-t border-slate-200/70 pt-6 text-left dark:border-slate-800">
      <h2 className="text-sm font-semibold">{t("off.snap.title")}</h2>
      <p className="mt-0.5 text-xs text-slate-500">{t("off.snap.updated", { when: formatDateTime(snap.d.at) })} · {t("off.snap.note")}</p>
      <p className="mt-4 text-xs text-slate-500">{t("dash.netWorth")}</p>
      <p className="tabular text-2xl font-semibold">{money(nw ? nw.data.net_worth : d.data.total_balance)}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-xs text-slate-500">{t("common.income")}</dt><dd className="tabular font-semibold text-income dark:text-income-dark">+{money(d.data.income)}</dd></div>
        <div><dt className="text-xs text-slate-500">{t("common.expense")}</dt><dd className="tabular font-semibold text-expense dark:text-expense-dark">−{money(d.data.expense)}</dd></div>
      </dl>
      {!hidden && d.data.recent.length > 0 && (
        <>
          <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("dash.recent")}</h3>
          <ul className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
            {d.data.recent.slice(0, 8).map((tx) => <TxRow key={tx.id} tx={tx} />)}
          </ul>
        </>
      )}
    </section>
  );
}
