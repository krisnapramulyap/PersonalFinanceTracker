"use client";
import Link from "next/link";
import { defaultSourceKind, buildSource, detectSource, CRYPTO_COINS, GOLD_BRAND_LABELS, type PriceSource, type PriceSourceKind } from "@/lib/price-source";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Plus, TrendingUp } from "lucide-react";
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
import { AddInvestmentModal } from "./add-investment";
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
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refreshNote, setRefreshNote] = useState<string | null>(null);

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
      if (r.failed.length) { setRefreshNote(t("inv.refreshFail", { s: r.failed.join(", ") })); toast.error(t("inv.refreshFail", { s: r.failed.join(", ") })); }
      else if (r.updated === 0 && (r.throttled ?? 0) > 0) { setRefreshNote(t("inv.refreshRecent")); toast.info(t("inv.refreshRecent")); }
      else if (r.updated === 0) { setRefreshNote(t("inv.refreshNone")); toast.info(t("inv.refreshNone")); }
      else { setRefreshNote(t("inv.refreshed", { n: r.updated })); toast.success(t("inv.refreshed", { n: r.updated })); }
      emitDataChanged(); load();
    } catch (e) { toast.error(friendlyError(e)); }
    setRefreshing(false);
  }
  const today = toDateInput(new Date());
  const openHolding = data?.holdings.find((h) => h.id === openId) ?? null;
  const allocation = useMemo(() => {
    const act = (data?.holdings ?? []).filter((h) => h.is_active && Number(h.market_value) > 0);
    const total = act.reduce((x, h) => x + Number(h.market_value), 0);
    const by = new Map<string, number>();
    for (const h of act) by.set(h.asset_type, (by.get(h.asset_type) ?? 0) + Number(h.market_value));
    return [...by.entries()].map(([type, v]) => ({ type: type as AssetType, pct: total > 0 ? (v / total) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
  }, [data]);
  // Buka halaman → perbarui diam-diam sekali bila ada harga otomatis yang belum diperbarui hari ini (IDX dibatasi server per 10 menit).
  const autoTried = useRef(false);
  useEffect(() => {
    if (!data || autoTried.current) return;
    autoTried.current = true;
    if (!data.holdings.some((h) => h.is_active && h.external_symbol && h.valued_at !== today)) return;
    api("/api/investments/refresh", { method: "POST" }).then(() => load()).catch(() => {});
  }, [data, today, load]);
  const s = data?.summary;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 text-xl font-bold">{t("inv.title")}</h1>
        {data && <Button onClick={() => setAdding(true)} data-testid="inv-add"><Plus className="h-4 w-4" /> {t("common.add")}</Button>}
        {data && data.accounts.length > 0 && <Button variant="secondary" onClick={() => setImporting(true)} data-testid="inv-import">{t("inv.import")}</Button>}
      </div>

      {data === null ? <Skeleton className="h-40" /> : data.holdings.length === 0 ? (
        <Card><EmptyState icon={<TrendingUp className="h-6 w-6" />} title={t("ia.empty")} description={t("inv.emptyDesc")}
          action={<Button onClick={() => setAdding(true)} data-testid="inv-add-empty">{t("ia.addMenu")}</Button>} /></Card>
      ) : (
        <>
          <section data-testid="inv-summary">
            <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              <Row label={t("inv.marketValue")} value={formatRupiah(s?.market_value ?? 0)} id="inv-mv" strong />
              <Row label={t("inv.cost")} value={formatRupiah(s?.cost ?? 0)} id="inv-cost" />
              <Row label={t("inv.unrealized")} value={signed(s?.unrealized ?? 0)} id="inv-unrealized" tone={gainColor(s?.unrealized ?? 0)} />
              <Row label={t("inv.realized")} value={signed(s?.realized ?? 0)} id="inv-realized" tone={gainColor(s?.realized ?? 0)} />
              <Row label={t("inv.dividends")} value={formatRupiah(s?.dividends ?? 0)} />
            </dl>
            <p className="mt-2 px-1 text-xs text-slate-500">{t("ia.summaryNote")}</p>
            {s?.share_of_net_worth != null && <p className="mt-1 px-1 text-xs text-slate-500" data-testid="inv-share">{t("inv.share", { pct: s.share_of_net_worth })}</p>}
          </section>

          {data.holdings.some((h) => h.is_active && h.external_symbol) && (
            <section className="rounded-2xl border border-slate-200/70 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <Button variant="secondary" className="w-full" onClick={refresh} loading={refreshing} data-testid="inv-refresh">{t("ia.updatePrices")}</Button>
              <p className="mt-2 text-xs text-slate-500" data-testid="inv-refresh-note">{refreshNote ?? t("ia.priceSources")}</p>
            </section>
          )}

          {allocation.length > 0 && (
            <section data-testid="inv-alloc">
              <h2 className="mb-2 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("ia.alloc")}</h2>
              <ul className="space-y-3 rounded-2xl border border-slate-200/70 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                {allocation.map((a) => (
                  <li key={a.type}>
                    <div className="flex justify-between text-sm"><span>{t(`inv.type.${a.type}` as MsgKey)}</span><span className="tabular font-semibold">{a.pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden><div className="h-full rounded-full bg-brand-600" style={{ width: `${a.pct}%` }} /></div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-2 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("ia.assets")}</h2>
            <ul data-testid="inv-list" className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {data.holdings.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => setOpenId(h.id)} data-holding={h.id} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50", !h.is_active && "opacity-60")}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{h.name}{h.symbol && h.symbol !== h.name ? <span className="ml-1.5 text-xs font-normal text-slate-500">{h.symbol}</span> : null}</p>
                      <p className="truncate text-xs text-slate-500">{h.is_active ? `${t(`inv.type.${h.asset_type}` as MsgKey)} · ${h.account_name}` : t("ia.detail.archived")}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular text-sm font-semibold">{formatRupiah(h.market_value)}</p>
                      <p className={cn("tabular text-xs", gainColor(Number(h.gain)))}>{signed(Number(h.gain))}{h.gain_pct !== null ? ` (${Number(h.gain_pct) > 0 ? "+" : ""}${Number(h.gain_pct)}%)` : ""}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-1">
            <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("inv.accounts")}</h2>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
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

      <HoldingDetail holding={openHolding} onClose={() => setOpenId(null)}
        onTrade={() => { if (openHolding) { setTrading(openHolding.id); setOpenId(null); } }}
        onEdit={() => { if (openHolding) { setEditing(openHolding); setOpenId(null); } }}
        onToggle={() => { if (openHolding) { void toggle(openHolding); setOpenId(null); } }}
        onDelete={() => { if (openHolding) { setDeleting(openHolding); setOpenId(null); } }} />
      <AddInvestmentModal open={adding} accounts={data?.accounts ?? []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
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
  const [src, setSrc] = useState<PriceSource>({ kind: "manual", arg: "" });
  const [custom, setCustom] = useState<{ sym: string; div: string }>({ sym: "", div: "1" });
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) { setF({ valued_at: toDateInput(new Date()), ...value }); setUnits(value.units != null ? String(value.units) : ""); const d = detectSource(value.external_symbol, value.price_divisor ?? 1); setSrc(d); setCustom({ sym: value.external_symbol ?? "", div: String(value.price_divisor ?? 1) }); } }, [value]);

  async function save() {
    if (!value) return;
    if (!f.name?.trim()) return toast.error(t("inv.nameReq"));
    if (!value.id && !f.account_id) return toast.error(t("inv.accReq"));
    const cd = Number(custom.div.replace(",", "."));
    const srcBody = src.kind === "custom" ? { external_symbol: custom.sym.trim().toUpperCase() || null, price_divisor: cd > 0 ? cd : 1 } : buildSource(src);
    if (src.kind !== "manual" && src.kind !== "gold_world" && !srcBody.external_symbol) return toast.error(t("inv.srcReq"));
    const u = units.trim() === "" ? null : Number(units.replace(",", "."));
    const body = {
      name: f.name.trim(), asset_type: f.asset_type ?? "other", symbol: f.symbol?.trim() || null, units: u !== null && Number.isFinite(u) && u >= 0 ? u : null,
      cost_basis: Number(f.cost_basis ?? 0), market_value: Number(f.market_value ?? 0), valued_at: f.valued_at || undefined,
      ...srcBody,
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
            <Select id="inv-type" value={f.asset_type ?? "other"} onChange={(e) => { const at = e.target.value as AssetType; setF({ ...f, asset_type: at }); if (!value?.id) { const kind = defaultSourceKind(at); setSrc({ kind, arg: kind === "crypto" ? "BTC" : "" }); } }}>
              {TYPES.map((k) => <option key={k} value={k}>{t(`inv.type.${k}` as MsgKey)}</option>)}
            </Select>
          </Field>
          <Field label={t("inv.symbol")} htmlFor="inv-symbol"><Input id="inv-symbol" maxLength={20} value={f.symbol ?? ""} onChange={(e) => setF({ ...f, symbol: e.target.value })} /></Field>
        </div>
        <Field label={t("inv.units")} htmlFor="inv-units"><Input id="inv-units" inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} /></Field>
        <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800" data-testid="inv-source">
          <Field label={t("inv.srcTitle")} htmlFor="inv-src" hint={t(`inv.srcHint.${src.kind}` as MsgKey)}>
            <Select id="inv-src" value={src.kind} onChange={(e) => { const kind = e.target.value as PriceSourceKind; setSrc({ kind, arg: kind === "gold_brand" ? "GLDANTAM" : kind === "crypto" ? "BTC" : "" }); }}>
              {(["manual", "gold_world", "gold_brand", "crypto", "idx", "custom"] as const).map((k) => <option key={k} value={k}>{t(`inv.src.kind.${k}` as MsgKey)}</option>)}
            </Select>
          </Field>
          {src.kind === "gold_brand" && (
            <Select aria-label={t("inv.srcBrand")} id="inv-brand" value={src.arg} onChange={(e) => setSrc({ ...src, arg: e.target.value })}>
              {Object.entries(GOLD_BRAND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          )}
          {src.kind === "crypto" && (
            <Select aria-label={t("inv.srcCoin")} id="inv-coin" value={src.arg} onChange={(e) => setSrc({ ...src, arg: e.target.value })}>
              {CRYPTO_COINS.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          )}
          {src.kind === "idx" && <Input aria-label={t("inv.srcIdx")} id="inv-idx" maxLength={4} placeholder="BBCA" value={src.arg} onChange={(e) => setSrc({ ...src, arg: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })} />}
          {src.kind === "custom" && (
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label={t("inv.autoSymbol")} id="inv-auto" maxLength={10} placeholder="USD" value={custom.sym} onChange={(e) => setCustom({ ...custom, sym: e.target.value })} />
              <Input aria-label={t("inv.divisor")} id="inv-div" inputMode="decimal" value={custom.div} onChange={(e) => setCustom({ ...custom, div: e.target.value })} />
            </div>
          )}
        </div>
        <AmountField id="inv-cost" label={t("inv.costField")} value={Number(f.cost_basis ?? 0)} onChange={(n) => setF({ ...f, cost_basis: n })} />
        <AmountField id="inv-mv" label={t("inv.mvField")} value={Number(f.market_value ?? 0)} onChange={(n) => setF({ ...f, market_value: n })} />
        <Field label={t("inv.date")} htmlFor="inv-date"><Input id="inv-date" type="date" max={toDateInput(new Date())} value={f.valued_at ?? ""} onChange={(e) => setF({ ...f, valued_at: e.target.value })} /></Field>
        <Button className="w-full" onClick={save} loading={saving} data-testid="inv-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

function Row({ label, value, id, strong, tone }: { label: string; value: string; id?: string; strong?: boolean; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-3">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className={cn("tabular text-right", strong ? "text-lg font-bold" : "text-sm font-semibold", tone)} data-testid={id}>{value}</dd>
    </div>
  );
}

/** Detail aset (seperti layar detail di iPhone): posisi, lalu tindakan. */
function HoldingDetail({ holding: h, onClose, onTrade, onEdit, onToggle, onDelete }: { holding: Holding | null; onClose: () => void; onTrade: () => void; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  const t = useT();
  const today = toDateInput(new Date());
  const avg = h && h.units && h.units > 0 ? Math.round(Number(h.cost_basis) / Number(h.units)) : null;
  const act = "flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/50";
  return (
    <Modal open={!!h} onClose={onClose} title={h?.name ?? ""}>
      {h && (
        <div className="space-y-4" data-testid="inv-detail">
          <p className="-mt-1 text-xs text-slate-500">{t(`inv.type.${h.asset_type}` as MsgKey)}</p>
          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 dark:divide-slate-800 dark:border-slate-800">
            <Row label={t("inv.marketValue")} value={formatRupiah(h.market_value)} strong />
            <Row label={t("inv.cost")} value={formatRupiah(h.cost_basis)} />
            <Row label={t("inv.unrealized")} value={`${signed(Number(h.gain))}${h.gain_pct !== null ? ` (${Number(h.gain_pct) > 0 ? "+" : ""}${Number(h.gain_pct)}%)` : ""}`} tone={gainColor(Number(h.gain))} />
            <Row label={t("inv.realized")} value={signed(Number(h.realized))} tone={gainColor(Number(h.realized))} />
            <Row label={t("inv.dividends")} value={formatRupiah(h.dividends)} />
            {h.units != null && <Row label={t("ia.detail.units")} value={Number(h.units).toLocaleString("id-ID", { maximumFractionDigits: 8 })} />}
            {avg != null && <Row label={t("ia.detail.avg")} value={formatRupiah(avg)} />}
            <Row label={t("ia.detail.account")} value={h.account_name} />
            {h.symbol && <Row label={t("ia.detail.code")} value={h.symbol} />}
          </dl>
          {h.note && <p className="text-sm text-slate-600 dark:text-slate-300">{h.note}</p>}
          <p className="text-xs text-slate-500" data-testid="inv-fresh">
            {t("inv.valuedOn", { date: formatDate(h.valued_at) })}{h.price_source ? ` · ${t(`inv.src.${h.price_source}` as MsgKey)}` : ""}{h.external_symbol && isStale(h.valued_at, today) ? ` · ${t("inv.stale")}` : ""}
          </p>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            <button type="button" className={cn(act, "text-brand-700 dark:text-brand-300")} onClick={onTrade} data-testid="inv-trades">{t("ia.detail.trade")}<ChevronRight className="h-4 w-4" aria-hidden /></button>
            <button type="button" className={act} onClick={onEdit} data-testid="inv-edit">{t("common.edit")}</button>
            <button type="button" className={act} onClick={onToggle}>{h.is_active ? t("inv.deactivate") : t("inv.activate")}</button>
            <button type="button" className={cn(act, "text-red-600 dark:text-red-400")} onClick={onDelete}>{t("inv.delete")}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
