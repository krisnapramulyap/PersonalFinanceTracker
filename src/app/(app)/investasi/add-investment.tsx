"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bitcoin, ChevronRight, Coins, Landmark, LineChart, PiggyBank, ScrollText, Shapes } from "lucide-react";
import { toast } from "sonner";
import { AmountField } from "@/components/forms";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatRupiah } from "@/lib/format";
import { buildDraft, hasUnits, parseDecimal, KINDS, LOT_SIZE, maturityDate, netInterest, unitsOf, type AddInput, type InvestmentKind } from "@/lib/investment-add";
import { toDateInput } from "@/lib/periods";
import { CRYPTO_COINS, CRYPTO_NAMES, GOLD_BRAND_LABELS } from "@/lib/price-source";
import { friendlyError, newClientRef } from "@/lib/utils";

interface InvAccount { id: string; name: string }
interface CashAccount { id: string; name: string; type: string }

const ICON: Record<InvestmentKind, typeof Coins> = { gold: Coins, mutual_fund: PiggyBank, stock: LineChart, deposit: Landmark, bond: ScrollText, crypto: Bitcoin, other: Shapes };
const toNum = parseDecimal;

const EMPTY: AddInput = {
  kind: "other", name: "", amount: 0, quantity: null, currentValue: null, since: toDateInput(new Date()),
  gold: { kind: "gold_world", arg: "" }, coin: "BTC", idx: true, inLots: true, months: 6, rate: null, tax: null, rollsOver: false,
  maturity: maturityDate(toDateInput(new Date()), 36), couponDay: 10,
};

/** "Investasi apa?": pilih jenis, lalu satu formulir per jenis (sama dengan aplikasi iPhone). */
export function AddInvestmentModal({ open, accounts, onClose, onSaved }: { open: boolean; accounts: InvAccount[]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [step, setStep] = useState<"kind" | "coin" | "form">("kind");
  const [f, setF] = useState<AddInput>(EMPTY);
  const [qty, setQty] = useState("");
  const [rateText, setRateText] = useState("");
  const [taxText, setTaxText] = useState("");
  const [query, setQuery] = useState("");
  const [accountId, setAccountId] = useState("");
  const [cashId, setCashId] = useState("");
  const [cash, setCash] = useState<CashAccount[]>([]);
  const [saving, setSaving] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [ref, setRef] = useState(newClientRef());

  useEffect(() => {
    if (!open) return;
    setStep("kind"); setF({ ...EMPTY, since: toDateInput(new Date()) }); setQty(""); setRateText(""); setTaxText(""); setQuery("");
    setAccountId(accounts.length === 1 ? accounts[0].id : ""); setCashId(""); setCreatedId(null); setRef(newClientRef());
    api<{ accounts: CashAccount[] }>("/api/ref").then((r) => setCash(r.accounts.filter((a) => a.type !== "investment" && a.type !== "credit"))).catch(() => {});
  }, [open, accounts]);

  const pick = (kind: InvestmentKind) => { setF((p) => ({ ...p, kind })); setStep(kind === "crypto" ? "coin" : "form"); };
  const input: AddInput = { ...f, quantity: qty.trim() ? toNum(qty) : null, rate: rateText.trim() ? toNum(rateText) : null, tax: taxText.trim() ? toNum(taxText) : null };
  const draft = buildDraft(input, CRYPTO_NAMES[f.coin]);
  const units = unitsOf(input);
  const coins = useMemo(() => CRYPTO_COINS.filter((c) => `${c} ${CRYPTO_NAMES[c]}`.toLowerCase().includes(query.trim().toLowerCase())), [query]);
  const set = (p: Partial<AddInput>) => setF((x) => ({ ...x, ...p }));
  const taxStd = f.kind === "bond" ? 10 : 20;

  async function save() {
    if (!draft) return;
    if (accounts.length > 1 && !accountId) return toast.error(t("ia.pickAccount"));
    setSaving(true);
    try {
      let id = createdId;
      if (!id) {
        let acc = accountId;
        if (!acc) acc = (await api<{ id: string }>("/api/accounts", { body: { name: t("ia.accountName"), type: "investment", initial_balance: 0 } })).id;
        id = (await api<{ id: string }>("/api/investments", { body: { ...draft, account_id: acc } })).id;
        setCreatedId(id);
      }
      if (units && draft.cost_basis > 0) {
        await api(`/api/investments/${id}/trades`, { body: {
          trade_type: "buy", units, amount: draft.cost_basis, occurred_at: f.since === toDateInput(new Date()) ? new Date().toISOString() : new Date(`${f.since}T12:00`).toISOString(),
          cash_account_id: cashId || null, client_ref: ref,
        } });
      }
      if (draft.external_symbol) await api("/api/investments/refresh", { method: "POST" }).catch(() => {}); // pelengkap: gagal pun aset sudah tersimpan
      toast.success(t("inv.saved"));
      emitDataChanged(); onSaved();
    } catch (e) {
      setSaving(false);
      return toast.error(createdId ? `${t("ia.partial")} ${friendlyError(e)}` : friendlyError(e));
    }
    setSaving(false);
  }

  const title = step === "kind" ? t("ia.title") : step === "coin" ? t("ia.coinTitle") : f.kind === "crypto" ? f.coin : t(`ia.kind.${f.kind}` as MsgKey);
  const dateField = (label: MsgKey, id: string, key: "since" | "maturity" = "since") => (
    <Field label={t(label)} htmlFor={id}><Input id={id} type="date" value={f[key]} min={key === "maturity" ? f.since : undefined} max={key === "since" ? toDateInput(new Date()) : undefined} onChange={(e) => set({ [key]: e.target.value })} /></Field>
  );
  const num = (label: string, id: string, v: string, on: (s: string) => void, hint?: string) => (
    <Field label={label} htmlFor={id} hint={hint}><Input id={id} inputMode="decimal" value={v} onChange={(e) => on(e.target.value)} placeholder="0" /></Field>
  );

  return (
    <Modal open={open} onClose={onClose} title={title}>
      {step !== "kind" && <button type="button" className="-mt-1 mb-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300" onClick={() => setStep(step === "form" && f.kind === "crypto" ? "coin" : "kind")} data-testid="ia-back"><ArrowLeft className="h-3.5 w-3.5" /> {t("ia.back")}</button>}

      {step === "kind" && (
        <div data-testid="ia-kinds">
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {KINDS.map((k) => { const Icon = ICON[k]; return (
              <li key={k}>
                <button type="button" onClick={() => pick(k)} data-kind={k} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{t(`ia.kind.${k}` as MsgKey)}</span><span className="block text-xs text-slate-500">{t(`ia.sub.${k}` as MsgKey)}</span></span>
                  <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />
                </button>
              </li>); })}
          </ul>
          <p className="mt-3 text-xs text-slate-500">{t("ia.footer")}</p>
        </div>
      )}

      {step === "coin" && (
        <div className="space-y-3" data-testid="ia-coins">
          <Input aria-label={t("ia.coinSearch")} placeholder={t("ia.coinSearch")} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {coins.map((c) => (
              <li key={c}><button type="button" data-coin={c} onClick={() => { set({ coin: c }); setStep("form"); }} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/60"><span className="font-semibold">{c}</span><span className="text-slate-500">{CRYPTO_NAMES[c]}</span></button></li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">{t("ia.coinNote")}</p>
        </div>
      )}

      {step === "form" && (
        <div className="space-y-4" data-testid="ia-form">
          {f.kind === "gold" && (<>
            <Field label={t("ia.name")} htmlFor="ia-name"><Input id="ia-name" maxLength={80} placeholder={t("ia.goldPh")} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label={t("ia.priceFollow")} htmlFor="ia-gold" hint={t(f.gold.kind === "gold_world" ? "ia.goldWorldNote" : "ia.goldBrandNote")}>
              <Select id="ia-gold" value={f.gold.kind === "gold_world" ? "world" : f.gold.arg} onChange={(e) => set({ gold: e.target.value === "world" ? { kind: "gold_world", arg: "" } : { kind: "gold_brand", arg: e.target.value } })}>
                <option value="world">{t("ia.goldWorld")}</option>
                {Object.entries(GOLD_BRAND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
            {num(t("ia.gram"), "ia-qty", qty, setQty)}
          </>)}

          {f.kind === "crypto" && num(t("ia.coinAmount", { code: f.coin }), "ia-qty", qty, setQty, t("ia.cryptoNote"))}

          {f.kind === "stock" && (<>
            <div role="group" aria-label={t("ia.exchange")} className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {([true, false] as const).map((v) => <button key={String(v)} type="button" aria-pressed={f.idx === v} onClick={() => set({ idx: v })} className={`min-h-10 rounded-lg text-sm font-semibold ${f.idx === v ? "bg-white shadow-card dark:bg-slate-900" : "text-slate-600 dark:text-slate-300"}`}>{t(v ? "ia.idx" : "ia.foreign")}</button>)}
            </div>
            <Field label={t("ia.stockCode")} htmlFor="ia-name"><Input id="ia-name" maxLength={20} placeholder="BBCA" value={f.name} onChange={(e) => set({ name: e.target.value.toUpperCase() })} /></Field>
            {f.idx && (
              <div role="group" aria-label={t("ia.unit")} className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {([true, false] as const).map((v) => <button key={String(v)} type="button" aria-pressed={f.inLots === v} onClick={() => set({ inLots: v })} className={`min-h-10 rounded-lg text-sm font-semibold ${f.inLots === v ? "bg-white shadow-card dark:bg-slate-900" : "text-slate-600 dark:text-slate-300"}`}>{t(v ? "ia.lot" : "ia.share")}</button>)}
              </div>
            )}
            {num(t("ia.qty"), "ia-qty", qty, setQty)}
          </>)}

          {(f.kind === "mutual_fund" || f.kind === "other") && <Field label={t(f.kind === "mutual_fund" ? "ia.fundName" : "ia.assetName")} htmlFor="ia-name"><Input id="ia-name" maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>}
          {f.kind === "deposit" && <Field label={t("ia.depName")} htmlFor="ia-name"><Input id="ia-name" maxLength={80} placeholder={t("ia.depPh")} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>}
          {f.kind === "bond" && <Field label={t("ia.series")} htmlFor="ia-name"><Input id="ia-name" maxLength={20} placeholder="SR021" value={f.name} onChange={(e) => set({ name: e.target.value.toUpperCase() })} /></Field>}

          <AmountField id="ia-amount" label={t(f.kind === "deposit" ? "ia.principal" : f.kind === "bond" ? "ia.nominal" : f.kind === "stock" ? "ia.totalCost" : "ia.cost")} value={f.amount} onChange={(n) => set({ amount: n })} />

          {(f.kind === "mutual_fund" || f.kind === "other") && (<>
            <AmountField id="ia-value" label={t("ia.currentValue")} value={f.currentValue ?? 0} onChange={(n) => set({ currentValue: n || null })} />
            <p className="-mt-2 text-xs text-slate-500">{t("ia.valueNote")}</p>
          </>)}

          {f.kind === "deposit" && (<>
            <div role="group" aria-label={t("ia.tenor")} className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {[1, 3, 6, 12, 24].map((m) => <button key={m} type="button" aria-pressed={f.months === m} onClick={() => set({ months: m })} className={`min-h-10 rounded-lg text-xs font-semibold ${f.months === m ? "bg-white shadow-card dark:bg-slate-900" : "text-slate-600 dark:text-slate-300"}`}>{t("ia.months", { n: m })}</button>)}
            </div>
            {dateField("ia.start", "ia-since")}
            <p className="flex justify-between text-sm"><span className="text-slate-500">{t("ia.maturity")}</span><span className="font-semibold">{maturityDate(f.since, f.months).split("-").reverse().join("/")}</span></p>
            {num(t("ia.ratePct"), "ia-rate", rateText, setRateText)}
            {num(t("ia.taxPct"), "ia-tax", taxText, setTaxText, t("ia.taxStd", { n: taxStd }))}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.rollsOver} onChange={(e) => set({ rollsOver: e.target.checked })} /> {t("ia.rollover")}</label>
            <p className="text-xs text-slate-500" data-testid="ia-interest">{input.rate && input.rate > 0 && f.amount > 0 ? t("ia.interestEst", { amt: formatRupiah(netInterest(f.amount, input.rate, f.months, input.tax ?? taxStd)) }) : t("ia.interestNote")}</p>
          </>)}

          {f.kind === "bond" && (<>
            {num(t("ia.couponPct"), "ia-rate", rateText, setRateText)}
            {dateField("ia.settle", "ia-since")}
            {dateField("ia.maturity", "ia-maturity", "maturity")}
            <Field label={t("ia.couponDay")} htmlFor="ia-cday"><Select id="ia-cday" value={String(f.couponDay)} onChange={(e) => set({ couponDay: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{t("ia.everyDay", { d })}</option>)}</Select></Field>
            {num(t("ia.taxPct"), "ia-tax", taxText, setTaxText, t("ia.taxStd", { n: taxStd }))}
            <p className="text-xs text-slate-500" data-testid="ia-interest">{input.rate && input.rate > 0 && f.amount > 0 ? t("ia.couponEst", { amt: formatRupiah(netInterest(f.amount, input.rate, 1, input.tax ?? taxStd)) }) : t("ia.couponNote")}</p>
          </>)}

          {hasUnits(f.kind) && dateField(f.kind === "stock" ? "ia.buyDate" : "ia.since", "ia-since")}

          {f.kind === "stock" && units && f.amount > 0 && <p className="text-xs text-slate-500" data-testid="ia-avg">{t("ia.avg", { units: units.toLocaleString("id-ID", { maximumFractionDigits: 4 }), price: formatRupiah(Math.round(f.amount / units)) })}</p>}
          {f.kind === "stock" && <p className="text-xs text-slate-500">{t(f.idx ? "ia.idxNote" : "ia.foreignNote", { lot: LOT_SIZE })}</p>}
          {f.kind === "gold" && f.amount > 0 && <p className="sr-only">{t("ia.goldWorldNote")}</p>}

          <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            {accounts.length > 1 && (
              <Field label={t("ia.invAccount")} htmlFor="ia-acc"><Select id="ia-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)}><option value="">{t("ia.choose")}</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            )}
            {hasUnits(f.kind) && (
              <Field label={t("ia.source")} htmlFor="ia-cash"><Select id="ia-cash" value={cashId} onChange={(e) => setCashId(e.target.value)}><option value="">{t("ia.sourceNone")}</option>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            )}
            <p className="text-xs text-slate-500">{cashId ? t("ia.sourceNote") : accounts.length === 0 ? t("ia.noAccNote") : t("ia.balanceNote")}</p>
          </div>

          <Button className="w-full" onClick={save} loading={saving} disabled={!draft} data-testid="ia-save">{t("common.save")}</Button>
        </div>
      )}
    </Modal>
  );
}
