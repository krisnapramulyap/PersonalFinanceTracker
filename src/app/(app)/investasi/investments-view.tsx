"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { AmountField } from "@/components/forms";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Select, Skeleton } from "@/components/ui";
import { AMOUNT_COLOR } from "@/components/tx-row";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { isStale } from "@/lib/market-data";
import { cn, friendlyError } from "@/lib/utils";
import { ImportModal, TradesModal } from "./investment-trades";

const TYPES = ["stock", "mutual_fund", "bond", "gold", "crypto", "deposit", "other"] as const;
type AssetType = (typeof TYPES)[number];

interface Holding {
  id: string; account_id: string; account_name: string; name: string; asset_type: AssetType; symbol: string | null; units: number | null;
  cost_basis: number; market_value: number; gain: number; gain_pct: number | null; valued_at: string; note: string | null; is_active: boolean;
  realized: number; dividends: number; trade_count: number;
  external_symbol: string | null; price_divisor: number; price_source: string | null; allocation_pct: number | null;
}
interface InvAccount { id: string; name: string; balance: number }
interface Resp { holdings: Holding[]; accounts: InvAccount[]; summary: { market_value: number; cost: number; unrealized: number; realized: number; dividends: number; share_of_net_worth: number | null } }

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatRupiah(Math.abs(n))}`;
const gainColor = (n: number) => (n > 0 ? AMOUNT_COLOR.income : n < 0 ? AMOUNT_COLOR.expense : "");

export function InvestmentsView() {
  const t = useT();
  const [data, setData] = useState<Resp | null>(null);
  const [editing, setEditing] = useState<Partial<Holding> | null>(null);
  const [deleting, setDeleting] = useState<Holding | null>(null);
  const [trading, setTrading] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api<Resp>("/api/investments")); } catch (e) { toast.error(friendlyError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  async function remove() {
    if (!deleting) return;
    try { await api(`/api/investments/${deleting.id}`, { method: "DELETE" }); toast.success(t("inv.deleted")); emitDataChanged(); load(); }
    catch (e) { toast.error(friendlyError(e)); }
    setDeleting(null);
  }
  async function toggle(h: Holding) {
    try { await api(`/api/investments/${h.id}`, { method: "PATCH", body: { is_active: !h.is_active } }); emitDataChanged(); load(); }
    catch (e) { toast.error(friendlyError(e)); }
  }

  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    try {
      const r = await api<{ updated: number; throttled?: number; failed: string[] }>("/api/investments/refresh", { method: "POST" });
      if (r.failed.length) toast.error(t("inv.refreshFail", { s: r.failed.join(", ") }));
      else if (r.updated === 0 && (r.throttled ?? 0) > 0) toast.info(t("inv.refreshRecent"));
      else if (r.updated === 0) toast.info(t("inv.refreshNone"));
      else toast.success(t("inv.refreshed", { n: r.updated }));
      emitDataChanged(); load();
    } catch (e) { toast.error(friendlyError(e)); }
    setRefreshing(false);
  }
  const today = toDateInput(new Date());
  const s = data?.summary;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("inv.title")}</h1>
        {data && data.holdings.some((h) => h.external_symbol) && <Button variant="secondary" onClick={refresh} loading={refreshing} data-testid="inv-refresh">{t("inv.refresh")}</Button>}
        {data && data.accounts.length > 0 && <Button variant="secondary" onClick={() => setImporting(true)} data-testid="inv-import">{t("inv.import")}</Button>}
        {data && data.accounts.length > 0 && <Button onClick={() => setEditing({ asset_type: "other", account_id: data.accounts[0].id })} data-testid="inv-add"><Plus className="h-4 w-4" /> {t("common.add")}</Button>}
      </div>

      {data === null ? <Skeleton className="h-40" /> : data.accounts.length === 0 ? (
        <Card><EmptyState icon={<TrendingUp className="h-6 w-6" />} title={t("inv.noAccount")} description={t("inv.noAccountDesc")}
          action={<Link href="/rekening" className="inline-flex h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white">{t("inv.goAccounts")}</Link>} /></Card>
      ) : (
        <>
          <section data-testid="inv-summary" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
            <p className="text-sm text-slate-500">{t("inv.marketValue")}</p>
            <p className="tabular mt-1 text-2xl font-bold" data-testid="inv-mv">{formatRupiah(s?.market_value ?? 0)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-slate-500">{t("inv.cost")}</dt><dd className="tabular font-semibold" data-testid="inv-cost">{formatRupiah(s?.cost ?? 0)}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("inv.realized")}</dt><dd className={cn("tabular font-semibold", gainColor(s?.realized ?? 0))} data-testid="inv-realized">{signed(s?.realized ?? 0)}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("inv.dividends")}</dt><dd className="tabular font-semibold">{formatRupiah(s?.dividends ?? 0)}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("inv.unrealized")}</dt><dd className={cn("tabular font-semibold", gainColor(s?.unrealized ?? 0))} data-testid="inv-unrealized">{signed(s?.unrealized ?? 0)}</dd></div>
            </dl>
            {s?.share_of_net_worth != null && <p className="mt-2 text-xs text-slate-500" data-testid="inv-share">{t("inv.share", { pct: s.share_of_net_worth })}</p>}
            <p className="mt-3 text-xs text-slate-500">{t("inv.note")}</p>
          </section>

          <p className="px-1 text-xs text-slate-500" data-testid="inv-how">{t("inv.how")}</p>

          {data.holdings.length === 0 ? (
            <Card><EmptyState icon={<TrendingUp className="h-6 w-6" />} title={t("inv.empty")} description={t("inv.emptyDesc")}
              action={<Button onClick={() => setEditing({ asset_type: "other", account_id: data.accounts[0].id })}>{t("inv.add")}</Button>} /></Card>
          ) : (
            <ul data-testid="inv-list" className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
              {data.holdings.map((h) => (
                <li key={h.id} className={cn("py-3", !h.is_active && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{h.name}{h.symbol ? <span className="ml-1.5 text-xs font-normal text-slate-500">{h.symbol}</span> : null}</p>
                      <p className="truncate text-xs text-slate-500">{t(`inv.type.${h.asset_type}` as MsgKey)} · {h.account_name} · {t("inv.valuedOn", { date: formatDate(h.valued_at) })}{h.price_source ? ` · ${t(`inv.src.${h.price_source}` as MsgKey)}` : ""}{h.external_symbol && isStale(h.valued_at, today) ? ` · ${t("inv.stale")}` : ""}{h.allocation_pct != null ? ` · ${t("inv.alloc", { pct: h.allocation_pct })}` : ""}{!h.is_active ? ` · ${t("inv.inactive")}` : ""}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular text-sm font-semibold">{formatRupiah(h.market_value)}</p>
                      <p className={cn("tabular text-xs", gainColor(Number(h.gain)))}>{signed(Number(h.gain))}{h.gain_pct !== null ? ` (${Number(h.gain_pct) > 0 ? "+" : ""}${Number(h.gain_pct)}%)` : ""}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-2 text-xs">
                    <button onClick={() => setTrading(h.id)} data-testid="inv-trades" className="rounded-md px-2 py-1 font-medium text-brand-700 hover:bg-slate-50 dark:text-brand-300 dark:hover:bg-slate-800">{t("inv.t.open")}{h.trade_count > 0 ? ` (${h.trade_count})` : ""}</button>
                    <button onClick={() => setEditing(h)} className="rounded-md px-2 py-1 text-brand-700 hover:bg-slate-50 dark:text-brand-300 dark:hover:bg-slate-800">{t("common.edit")}</button>
                    <button onClick={() => toggle(h)} className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">{h.is_active ? t("inv.deactivate") : t("inv.activate")}</button>
                    <button onClick={() => setDeleting(h)} className="rounded-md px-2 py-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">{t("inv.delete")}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <section className="space-y-1">
            <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("inv.accounts")}</h2>
            <ul className="divide-y divide-slate-100 border-y border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
              {data.accounts.map((a) => (
                <li key={a.id}><Link href={`/rekening/${a.id}`} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="truncate font-medium">{a.name}</span>
                  <span className="tabular text-xs text-slate-500">{t("inv.accBalance", { amt: formatRupiah(a.balance) })}</span>
                </Link></li>
              ))}
            </ul>
          </section>
        </>
      )}

      <TradesModal holding={data?.holdings.find((h) => h.id === trading) ?? null} onClose={() => setTrading(null)} onChanged={load} />
      <ImportModal open={importing} accountId={data?.accounts[0]?.id ?? ""} accounts={data?.accounts ?? []} onClose={() => setImporting(false)} onDone={load} />
      <HoldingForm value={editing} accounts={data?.accounts ?? []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <ConfirmDialog open={!!deleting} title={t("inv.delTitle")} message={t("inv.delMsg")} confirmLabel={t("inv.delete")} danger onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
}

function HoldingForm({ value, accounts, onClose, onSaved }: { value: Partial<Holding> | null; accounts: InvAccount[]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [f, setF] = useState<Partial<Holding>>({});
  const [units, setUnits] = useState("");
  const [divisor, setDivisor] = useState("1");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) { setF({ valued_at: toDateInput(new Date()), ...value }); setUnits(value.units != null ? String(value.units) : ""); setDivisor(String(value.price_divisor ?? 1)); } }, [value]);

  async function save() {
    if (!value) return;
    if (!f.name?.trim()) return toast.error(t("inv.nameReq"));
    if (!value.id && !f.account_id) return toast.error(t("inv.accReq"));
    const u = units.trim() === "" ? null : Number(units.replace(",", "."));
    const body = {
      name: f.name.trim(), asset_type: f.asset_type ?? "other", symbol: f.symbol?.trim() || null, units: u !== null && Number.isFinite(u) && u >= 0 ? u : null,
      cost_basis: Number(f.cost_basis ?? 0), market_value: Number(f.market_value ?? 0), valued_at: f.valued_at || undefined,
      external_symbol: f.external_symbol?.trim().toUpperCase() || null, price_divisor: Number(divisor.replace(",", ".")) > 0 ? Number(divisor.replace(",", ".")) : 1,
    };
    setSaving(true);
    try {
      if (value.id) await api(`/api/investments/${value.id}`, { method: "PATCH", body });
      else await api("/api/investments", { body: { ...body, account_id: f.account_id } });
    } catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false);
    toast.success(t("inv.saved"));
    emitDataChanged(); onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("inv.formEdit") : t("inv.formNew")}>
      <div className="space-y-4">
        {!value?.id && (
          <Field label={t("inv.account")} htmlFor="inv-acc">
            <Select id="inv-acc" value={f.account_id ?? ""} onChange={(e) => setF({ ...f, account_id: e.target.value })}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t("inv.name")} htmlFor="inv-name"><Input id="inv-name" maxLength={80} placeholder={t("inv.namePh")} value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("inv.assetType")} htmlFor="inv-type">
            <Select id="inv-type" value={f.asset_type ?? "other"} onChange={(e) => setF({ ...f, asset_type: e.target.value as AssetType })}>
              {TYPES.map((k) => <option key={k} value={k}>{t(`inv.type.${k}` as MsgKey)}</option>)}
            </Select>
          </Field>
          <Field label={t("inv.symbol")} htmlFor="inv-symbol"><Input id="inv-symbol" maxLength={20} value={f.symbol ?? ""} onChange={(e) => setF({ ...f, symbol: e.target.value })} /></Field>
        </div>
        <Field label={t("inv.units")} htmlFor="inv-units"><Input id="inv-units" inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} /></Field>
        <Field label={t("inv.autoSymbol")} htmlFor="inv-auto" hint={t("inv.autoHint")}><Input id="inv-auto" maxLength={10} value={f.external_symbol ?? ""} onChange={(e) => setF({ ...f, external_symbol: e.target.value })} /></Field>
        {f.external_symbol?.trim() ? <Field label={t("inv.divisor")} htmlFor="inv-div" hint={t("inv.divisorHint")}><Input id="inv-div" inputMode="decimal" value={divisor} onChange={(e) => setDivisor(e.target.value)} /></Field> : null}
        <AmountField id="inv-cost" label={t("inv.costField")} value={Number(f.cost_basis ?? 0)} onChange={(n) => setF({ ...f, cost_basis: n })} />
        <AmountField id="inv-mv" label={t("inv.mvField")} value={Number(f.market_value ?? 0)} onChange={(n) => setF({ ...f, market_value: n })} />
        <Field label={t("inv.date")} htmlFor="inv-date"><Input id="inv-date" type="date" max={toDateInput(new Date())} value={f.valued_at ?? ""} onChange={(e) => setF({ ...f, valued_at: e.target.value })} /></Field>
        <Button className="w-full" onClick={save} loading={saving} data-testid="inv-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
