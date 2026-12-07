"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AmountField, Segmented, useRef2 } from "@/components/forms";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { AMOUNT_COLOR } from "@/components/tx-row";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { parseInvestmentCsv, type ImportRow } from "@/lib/investment-import";
import { toDateInput } from "@/lib/periods";
import { cn, friendlyError, newClientRef } from "@/lib/utils";

export interface TradeHolding { id: string; name: string; account_id: string; units: number | null; cost_basis: number; market_value: number; realized: number; dividends: number }
interface Trade { id: string; trade_type: "buy" | "sell" | "dividend"; units: number | null; price: number | null; amount: number; fee: number; occurred_at: string; note: string | null; transfer_id: string | null; transaction_id: string | null }
interface Price { id: string; price: number; as_of: string }

const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : 0; };

export function TradesModal({ holding, onClose, onChanged }: { holding: TradeHolding | null; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const { accounts } = useRef2(false);
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [prices, setPrices] = useState<Price[]>([]);
  const [type, setType] = useState<"buy" | "sell" | "dividend">("buy");
  const [units, setUnits] = useState("");
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState(0);
  const [fee, setFee] = useState(0);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [cash, setCash] = useState("");
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());
  const [newPrice, setNewPrice] = useState("");
  const [priceDate, setPriceDate] = useState(toDateInput(new Date()));
  const id = holding?.id;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [a, b] = await Promise.all([
        api<{ rows: Trade[] }>(`/api/investments/${id}/trades`),
        api<{ rows: Price[] }>(`/api/investments/${id}/prices`),
      ]);
      setTrades(a.rows); setPrices(b.rows);
    } catch (e) { toast.error(friendlyError(e)); }
  }, [id]);
  useEffect(() => { setTrades(null); setType("buy"); setUnits(""); setPrice(""); setAmount(0); setFee(0); setCash(""); setNewPrice(""); setRef(newClientRef()); load(); }, [load]);

  const cashAccounts = useMemo(() => accounts.filter((a) => a.type !== "investment" && a.is_active), [accounts]);
  if (!holding) return <Modal open={false} onClose={onClose} title="" children={null} />;
  const isDiv = type === "dividend";
  const gross = isDiv ? amount : amount > 0 ? amount : Math.round(num(units) * num(price) * 100) / 100;

  async function save() {
    if (!holding) return;
    if (!isDiv && num(units) <= 0) return toast.error(t("inv.t.unitsReq"));
    if (gross <= 0) return toast.error(t("inv.t.amountReq"));
    setSaving(true);
    try {
      await api(`/api/investments/${holding.id}/trades`, { body: {
        trade_type: type, units: isDiv ? null : num(units), price: isDiv || !price ? null : num(price), amount: gross, fee: isDiv ? 0 : fee,
        occurred_at: new Date(`${date}T12:00:00`).toISOString(), cash_account_id: cash || null, client_ref: ref,
      } });
    } catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false); setUnits(""); setPrice(""); setAmount(0); setFee(0); setRef(newClientRef());
    toast.success(t("inv.t.saved"));
    emitDataChanged(); onChanged(); load();
  }
  async function remove(tr: Trade) {
    try { await api(`/api/investment-trades/${tr.id}`, { method: "DELETE" }); toast.success(t("inv.t.deleted")); emitDataChanged(); onChanged(); load(); }
    catch (e) { toast.error(friendlyError(e)); }
  }
  async function savePrice() {
    if (!holding) return;
    if (num(newPrice) <= 0) return toast.error(t("inv.t.priceReq"));
    try { await api(`/api/investments/${holding.id}/prices`, { body: { price: num(newPrice), as_of: priceDate } }); }
    catch (e) { return toast.error(friendlyError(e)); }
    setNewPrice(""); toast.success(t("inv.t.priceSaved")); emitDataChanged(); onChanged(); load();
  }

  const avg = holding.units && holding.units > 0 ? holding.cost_basis / holding.units : null;
  return (
    <Modal open onClose={onClose} title={t("inv.t.title", { name: holding.name })} wide>
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4" data-testid="inv-position">
          <div><dt className="text-xs text-slate-500">{t("inv.t.units")}</dt><dd className="tabular font-semibold" data-testid="pos-units">{holding.units ?? "—"}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inv.t.avgCost")}</dt><dd className="tabular font-semibold">{avg ? formatRupiah(avg) : "—"}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inv.t.realized")}</dt><dd className={cn("tabular font-semibold", Number(holding.realized) > 0 ? AMOUNT_COLOR.income : Number(holding.realized) < 0 ? AMOUNT_COLOR.expense : "")} data-testid="pos-realized">{formatRupiah(holding.realized)}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inv.t.dividends")}</dt><dd className="tabular font-semibold">{formatRupiah(holding.dividends)}</dd></div>
        </dl>

        <section className="space-y-3 border-t border-slate-200/70 pt-4 dark:border-slate-800">
          <Segmented items={[{ key: "buy", label: t("inv.t.buy") }, { key: "sell", label: t("inv.t.sell") }, { key: "dividend", label: t("inv.t.dividend") }]} value={type} onChange={(v) => setType(v as typeof type)} />
          {isDiv ? (
            <AmountField id="tr-amount" label={t("inv.t.divAmount")} value={amount} onChange={setAmount} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("inv.t.unitsF")} htmlFor="tr-units"><Input id="tr-units" inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} /></Field>
                <Field label={t("inv.t.priceF")} htmlFor="tr-price"><Input id="tr-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
              </div>
              <p className="tabular text-xs text-slate-500" data-testid="tr-gross">{t("inv.t.gross", { amt: formatRupiah(gross) })}</p>
              <AmountField id="tr-fee" label={t("inv.t.fee")} value={fee} onChange={setFee} />
            </>
          )}
          <Field label={t("common.date")} htmlFor="tr-date"><Input id="tr-date" type="date" max={toDateInput(new Date())} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={t("inv.t.cash")} htmlFor="tr-cash" hint={t(type === "buy" ? "inv.t.cashBuy" : type === "sell" ? "inv.t.cashSell" : "inv.t.cashDiv")}>
            <Select id="tr-cash" value={cash} onChange={(e) => setCash(e.target.value)}>
              <option value="">{t("inv.t.cashNone")}</option>
              {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <Button className="w-full" onClick={save} loading={saving} data-testid="tr-save">{t("common.save")}</Button>
        </section>

        <section className="space-y-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold">{t("inv.t.priceTitle")}</h3>
          <div className="flex items-end gap-2">
            <Field label={t("inv.t.priceF")} htmlFor="pr-price"><Input id="pr-price" inputMode="decimal" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} /></Field>
            <Field label={t("common.date")} htmlFor="pr-date"><Input id="pr-date" type="date" max={toDateInput(new Date())} value={priceDate} onChange={(e) => setPriceDate(e.target.value)} /></Field>
            <Button variant="secondary" onClick={savePrice} data-testid="pr-save">{t("inv.t.priceSave")}</Button>
          </div>
          {prices.length > 0 && <p className="text-xs text-slate-500" data-testid="pr-last">{t("inv.t.priceLast", { p: formatRupiah(prices[0].price), d: formatDate(prices[0].as_of) })}</p>}
        </section>

        <section className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
          <h3 className="mb-1 text-sm font-semibold">{t("inv.t.history")}</h3>
          {trades && trades.length === 0 && <p className="text-sm text-slate-500">{t("inv.t.none")}</p>}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800" data-testid="tr-list">
            {(trades ?? []).map((tr) => (
              <li key={tr.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t(`inv.t.${tr.trade_type}` as MsgKey)}{tr.units ? ` · ${tr.units} × ${formatRupiah(tr.price ?? 0)}` : ""}</p>
                  <p className="text-xs text-slate-500">{formatDate(tr.occurred_at)}{tr.fee > 0 ? ` · ${t("inv.t.feeShort", { amt: formatRupiah(tr.fee) })}` : ""}{tr.transfer_id || tr.transaction_id ? ` · ${t("inv.t.cashLinked")}` : ""}</p>
                </div>
                <p className="tabular font-semibold">{formatRupiah(tr.amount)}</p>
                <button onClick={() => remove(tr)} aria-label={t("common.delete")} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}

export function ImportModal({ open, accountId, accounts, onClose, onDone }: { open: boolean; accountId: string; accounts: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [acc, setAcc] = useState(accountId);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) { setText(""); setAcc(accountId); } }, [open, accountId]);
  const parsed = useMemo(() => (text.trim() ? parseInvestmentCsv(text) : null), [text]);

  async function onFile(f: File | undefined) { if (f) setText(await f.text()); }
  async function run() {
    if (!parsed || parsed.rows.length === 0) return;
    setSaving(true);
    try {
      const r = await api<{ added: number; skipped: number }>("/api/investments/import", { body: { account_id: acc, rows: parsed.rows as ImportRow[] } });
      toast.success(t("inv.imp.done", { n: r.added, s: r.skipped }));
      emitDataChanged(); onDone(); onClose();
    } catch (e) { toast.error(friendlyError(e)); }
    setSaving(false);
  }
  return (
    <Modal open={open} onClose={onClose} title={t("inv.imp.title")} wide>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">{t("inv.imp.help")}</p>
        <Field label={t("inv.account")} htmlFor="imp-acc"><Select id="imp-acc" value={acc} onChange={(e) => setAcc(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => onFile(e.target.files?.[0])} aria-label={t("inv.imp.file")} className="block w-full text-sm" data-testid="imp-file" />
        <textarea aria-label={t("inv.imp.paste")} data-testid="imp-text" value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="date,type,name,units,price,fee"
          className="w-full rounded-lg border border-slate-300 bg-white p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
        {parsed && (
          <div className="space-y-2 text-sm" data-testid="imp-preview">
            <p className="font-medium">{t("inv.imp.preview", { n: parsed.rows.length, e: parsed.errors.length })}</p>
            {parsed.errors.slice(0, 5).map((er) => <p key={er.line} className="text-xs text-red-600 dark:text-red-400">{t("inv.imp.line", { n: er.line })}: {er.message}</p>)}
          </div>
        )}
        <Button className="w-full" onClick={run} loading={saving} disabled={!parsed || parsed.rows.length === 0 || parsed.errors.length > 0} data-testid="imp-run">{t("inv.imp.run")}</Button>
      </div>
    </Modal>
  );
}
