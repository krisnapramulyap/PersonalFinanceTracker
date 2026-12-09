"use client";
import { categoryLabel, sortWithChildren } from "@/lib/category-keys";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { IconBadge } from "@/components/category-icon";
import { AllocationPicker, ReservePicker, TransferExtras, type ReserveLine } from "@/components/pocket-ui";
import { Button, Field, Input, Modal, Select, Skeleton, Textarea } from "@/components/ui";
import { useSync, sendQueued } from "@/components/sync-provider";
import { emitDataChanged } from "@/lib/events";
import type { QueuedTx } from "@/lib/offline";
import { ZeroKeys } from "@/components/forms";
import { formatAmountInput, formatRupiah, parseAmount } from "@/lib/format";
import { formatForeign, impliedRate, isForeign, parseRate, toBase } from "@/lib/currency";
import { parseDecimal } from "@/lib/investment-add";
import { toDateInput, toTimeInput } from "@/lib/periods";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { loadRefData } from "@/lib/ref-data";
import { FxSuggest } from "@/components/fx-suggest";
import type { AccountBalance, AllocMethod, Category, Pocket, TxDetail } from "@/lib/types";
import { cn, friendlyError, newClientRef } from "@/lib/utils";

export type TxTab = "expense" | "income" | "transfer";

const TABS: { key: TxTab; label: MsgKey; active: string }[] = [
  { key: "expense", label: "common.expense", active: "bg-white text-expense shadow-sm dark:bg-slate-700 dark:text-expense-dark" },
  { key: "income", label: "common.income", active: "bg-white text-income shadow-sm dark:bg-slate-700 dark:text-income-dark" },
  { key: "transfer", label: "common.transfer", active: "bg-white text-transfer shadow-sm dark:bg-slate-700 dark:text-transfer-dark" },
];

const PAYMENT_METHODS: { value: string; label: MsgKey }[] = [
  { value: "", label: "te.pick" },
  { value: "cash", label: "pay.cash" },
  { value: "debit", label: "pay.debit" },
  { value: "credit", label: "pay.credit" },
  { value: "transfer", label: "pay.transfer" },
  { value: "qris", label: "pay.qris" },
  { value: "ewallet", label: "pay.ewallet" },
  { value: "other", label: "pay.other" },
];

export function TransactionModal({ open, onClose, initialTab = "expense", editTx = null }: { open: boolean; onClose: () => void; initialTab?: TxTab; editTx?: TxDetail | null }) {
  const t = useT();
  const [tab, setTab] = useState<TxTab>(initialTab);
  const [accounts, setAccounts] = useState<AccountBalance[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pockets, setPockets] = useState<Pocket[]>([]);
  const { userId, queue, queueEdit, online } = useSync();
  const [saving, setSaving] = useState(false);
  const [clientRef, setClientRef] = useState(newClientRef);

  // field
  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [fee, setFee] = useState(0);
  // multi-mata uang: nominal asing (teks desimal), kurs ke Rp, dan nominal diterima rekening tujuan asing
  const [fxAmountStr, setFxAmountStr] = useState("");
  const [fxRateStr, setFxRateStr] = useState("");
  const [toAmountStr, setToAmountStr] = useState("");
  const [date, setDate] = useState(toDateInput(new Date()));
  const [time, setTime] = useState(toTimeInput(new Date()));
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [note, setNote] = useState("");
  // versi baris saat form ubah dibuka (kontrol bentrok antar-perangkat); null bila belum/tidak bisa diambil (offline) → simpan tanpa kontrol
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    setVersion(null);
    if (!open || !editTx) return;
    let alive = true;
    api<{ version: string }>(`/api/transactions/${editTx.id}`).then((r) => { if (alive) setVersion(r.version); }).catch(() => {});
    return () => { alive = false; };
  }, [open, editTx]);
  const [showMore, setShowMore] = useState(false);
  // alokasi Pocket
  const [allocMethod, setAllocMethod] = useState<AllocMethod>("manual");
  const [allocPocket, setAllocPocket] = useState("");
  const [allocOverdraw, setAllocOverdraw] = useState(false);
  const [reserve, setReserve] = useState<ReserveLine[] | null>(null);
  const [reserveErr, setReserveErr] = useState<string | null>(null);
  const [destPocket, setDestPocket] = useState("");
  const [reservationIds, setReservationIds] = useState<string[]>([]);

  function resetForm() {
    const now = new Date();
    setAmount(0);
    setCategoryId("");
    setFee(0);
    setDate(toDateInput(now));
    setTime(toTimeInput(now));
    setDescription("");
    setPaymentMethod("");
    setNote("");
    setShowMore(false);
    setAllocPocket(""); setAllocOverdraw(false); setReserve(null); setReserveErr(null); setDestPocket(""); setReservationIds([]);
    setClientRef(newClientRef());
  }

  useEffect(() => {
    if (!open) return;
    setTab(editTx ? (editTx.kind as TxTab) : initialTab);
    resetForm();
    if (editTx) {
      const d = new Date(editTx.occurred_at);
      setAmount(Number(editTx.amount));
      setCategoryId(editTx.category_id ?? "");
      setAccountId(editTx.account_id);
      setDate(toDateInput(d));
      setTime(toTimeInput(d));
      setDescription(editTx.description ?? "");
      setPaymentMethod(editTx.payment_method ?? "");
      setNote(editTx.note ?? "");
      setShowMore(!!(editTx.note || editTx.payment_method));
    }
    const apply = (list: AccountBalance[], cats: Category[], pks: Pocket[]) => {
      setAccounts(list);
      setPockets(pks);
      setCategories(cats);
      setAccountId((cur) => (list.some((a) => a.id === cur) ? cur : list[0]?.id ?? ""));
      setToAccountId((cur) => (list.some((a) => a.id === cur) ? cur : list[1]?.id ?? ""));
    };
    loadRefData(userId)
      .then((d) => {
        apply(d.accounts, d.categories, d.pockets);
        if (d.fromCache) toast.info(t("te.offlineNote"));
      })
      .catch((err) => { setAccounts([]); toast.error(friendlyError(err)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, editTx]);

  const visibleCategories = useMemo(() => sortWithChildren(categories.filter((c) => c.kind === tab)), [categories, tab]);
  const selectedAccount = accounts?.find((a) => a.id === accountId);
  const isCredit = selectedAccount?.type === "credit";
  const fxCur = !editTx && isForeign(selectedAccount?.currency) ? selectedAccount!.currency! : null;
  const toFxCur = !editTx && tab === "transfer" ? (isForeign(accounts?.find((a) => a.id === toAccountId)?.currency) ? accounts!.find((a) => a.id === toAccountId)!.currency! : null) : null;
  const fxNative = fxCur ? parseDecimal(fxAmountStr) ?? 0 : 0;
  const fxRate = fxCur ? parseRate(fxRateStr) ?? 0 : 0;
  const fxBase = fxCur && fxNative > 0 && fxRate > 0 ? toBase(fxNative, fxRate) : 0;
  const toNative = toFxCur ? parseDecimal(toAmountStr) ?? 0 : 0;
  const accountPockets = pockets.filter((p) => p.account_id === accountId);
  const showAlloc = tab === "expense" && !editTx && !!selectedAccount && !isCredit && accountPockets.length > 0;
  const showReserve = tab === "expense" && !editTx && isCredit;

  // metode bawaan rekening menjadi pilihan awal; tetap bisa diganti per transaksi
  useEffect(() => {
    setAllocMethod(selectedAccount?.default_alloc_method ?? "manual");
    setAllocPocket(""); setAllocOverdraw(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, selectedAccount?.default_alloc_method]);

  // rekening asing: nilai dasar (Rp) menjadi `amount` lokal agar pemeriksaan Pocket/alokasi memakai nilai yang sama dengan server
  useEffect(() => { if (fxCur) setAmount(fxBase); }, [fxCur, fxBase]);

  function switchTab(next: TxTab) {
    setTab(next);
    setCategoryId("");
  }

  async function save() {
    if (fxCur && (fxNative <= 0 || fxRate <= 0)) return toast.error(t("fx.fill"));
    if (!fxCur && amount <= 0) return toast.error(t("te.amountFirst"));
    if (toFxCur && toNative <= 0 && !(fxCur && fxCur === toFxCur)) return toast.error(t("fx.toAmountFirst"));
    if (!accountId) return toast.error(t("te.pickAccount"));
    const occurredAt = new Date(`${date}T${time || "00:00"}`);
    if (Number.isNaN(occurredAt.getTime())) return toast.error(t("te.badDate"));

    const item: QueuedTx = {
      client_ref: clientRef,
      kind: tab,
      amount: fxCur ? fxNative : amount,
      fx_rate: fxCur ? fxRate : null,
      to_amount: toFxCur ? (toNative > 0 ? toNative : fxNative) : null,
      account_id: accountId,
      to_account_id: tab === "transfer" ? toAccountId : null,
      category_id: tab === "transfer" ? null : categoryId || null,
      fee: tab === "transfer" ? fee : 0,
      occurred_at: occurredAt.toISOString(),
      description: description.trim() || (tab === "transfer" ? null : categories.find((c) => c.id === categoryId)?.name ?? null),
      note: note.trim() || null,
      payment_method: tab === "transfer" ? null : paymentMethod || null,
      source: "manual",
      created_at: new Date().toISOString(),
      attempts: 0,
    };
    if (tab === "transfer" && (!toAccountId || toAccountId === accountId)) return toast.error(t("te.diffAccount"));
    if (tab !== "transfer" && !categoryId) return toast.error(t("te.pickCategory"));
    if (showAlloc && allocMethod === "direct" && !allocPocket) return toast.error(t("pk.pickPocket"));
    if (showAlloc && allocMethod === "unallocated" && amount > Number(selectedAccount!.unallocated) && !allocOverdraw) {
      return toast.error(t("pk.unallocShort", { amt: formatRupiah(Math.max(Number(selectedAccount!.unallocated), 0)) }));
    }
    if (showReserve && reserveErr) return toast.error(reserveErr);
    if (showAlloc) {
      item.alloc_method = allocMethod;
      item.alloc_pocket_id = allocMethod === "direct" ? allocPocket : null;
      item.alloc_overdraw = allocMethod === "unallocated" ? allocOverdraw : null;
    }
    if (showReserve && reserve) item.reserve = reserve;
    if (tab === "transfer") {
      item.dest_pocket_id = destPocket || null;
      item.use_reservation_ids = reservationIds.length ? reservationIds : null;
    }

    setSaving(true);
    try {
      if (editTx) {
        const patch = {
          account_id: accountId, category_id: categoryId, amount, occurred_at: occurredAt.toISOString(),
          description: item.description, note: item.note, payment_method: item.payment_method,
        };
        try {
          if (!online) throw new TypeError("Failed to fetch");
          await api(`/api/transactions/${editTx.id}`, { method: "PATCH", body: { ...patch, if_version: version } });
        } catch (err) {
          if (/fetch|network|load failed/i.test((err as Error).message)) {
            // offline: simpan perubahan di antrean dengan versi dasar; bentrok ditangani saat sinkron
            await queueEdit({
              client_ref: crypto.randomUUID(), op: "update", target_id: editTx.id, base_version: version, patch,
              label: editTx.description || editTx.category_name || "—", created_at: new Date().toISOString(), attempts: 0,
            });
            toast.success(t("qe.queuedEdit"));
            onClose();
            setSaving(false);
            return;
          }
          toast.error(friendlyError(err));
          if ((err as { status?: number }).status === 409) { emitDataChanged(); onClose(); }
          setSaving(false);
          return;
        }
        toast.success(t("te.changesSaved"));
        emitDataChanged();
        onClose();
        setSaving(false);
        return;
      }
      if (!online) throw new TypeError("Failed to fetch");
      await sendQueued(item);
      toast.success(tab === "transfer" ? t("te.transferSaved") : t("te.txSaved"));
    } catch (err) {
      if (/fetch|network|load failed/i.test((err as Error).message ?? "")) {
        await queue(item); // aman dari duplikat: client_ref sama saat disinkronkan
        toast.success(t("te.queued"));
      } else {
        toast.error(friendlyError(err));
        setSaving(false);
        return;
      }
    }
    emitDataChanged();
    onClose();
    setSaving(false);
  }

  const accent = tab === "income" ? "text-income dark:text-income-dark" : tab === "expense" ? "text-expense dark:text-expense-dark" : "text-transfer dark:text-transfer-dark";

  return (
    <Modal open={open} onClose={onClose} title={editTx ? t("te.titleEdit") : t("te.titleNew")}>
      <div className="space-y-5">
        <div className={cn("grid gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800", editTx ? "grid-cols-1" : "grid-cols-3")} role="tablist">
          {TABS.filter((x) => !editTx || x.key === tab).map((x) => (
            <button
              key={x.key}
              role="tab"
              aria-selected={tab === x.key}
              onClick={() => switchTab(x.key)}
              className={cn("rounded-lg py-2 text-sm font-semibold transition", tab === x.key ? x.active : "text-slate-500")}
            >
              {t(x.label)}
            </button>
          ))}
        </div>

        {fxCur && (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700" data-testid="fx-block">
            <Field label={t("fx.amountIn", { cur: fxCur })} htmlFor="fx-amount">
              <Input id="fx-amount" inputMode="decimal" autoComplete="off" autoFocus className="tabular text-lg font-semibold" placeholder="0" value={fxAmountStr} onChange={(e) => setFxAmountStr(e.target.value)} />
            </Field>
            <Field label={t("fx.rateLabel", { cur: fxCur })} htmlFor="fx-rate" hint={t("fx.rateHint")}>
              <Input id="fx-rate" inputMode="decimal" autoComplete="off" className="tabular" placeholder="16.000" value={fxRateStr} onChange={(e) => setFxRateStr(e.target.value)} />
            </Field>
            <FxSuggest currency={fxCur} onUse={setFxRateStr} />
            <p className="tabular text-sm text-slate-600 dark:text-slate-300" data-testid="fx-preview">{fxBase > 0 ? t("fx.preview", { base: formatRupiah(fxBase) }) : t("fx.previewEmpty")}</p>
          </div>
        )}
        <div className={cn("text-center", fxCur && "hidden")}>
          <label htmlFor="amount" className="text-xs font-medium text-slate-500">{t("te.amount")}</label>
          <div className={cn("mt-1 flex items-baseline justify-center gap-1", accent)}>
            <span className="text-xl font-semibold">Rp</span>
            <input
              id="amount"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={formatAmountInput(amount)}
              onChange={(e) => setAmount(Math.min(parseAmount(e.target.value), 999_999_999_999))}
              placeholder="0"
              className="tabular w-full max-w-[16rem] bg-transparent text-center text-4xl font-bold outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
            />
          </div>
          <ZeroKeys value={amount} onChange={setAmount} max={999_999_999_999} className="mx-auto mt-3 max-w-[16rem]" />
        </div>
        {toFxCur && (
          <Field label={t("fx.receivedIn", { cur: toFxCur })} htmlFor="fx-to-amount" hint={fxCur === toFxCur ? t("fx.sameCurHint") : t("fx.toHint")}>
            <Input id="fx-to-amount" inputMode="decimal" autoComplete="off" className="tabular" placeholder="0" value={toAmountStr} onChange={(e) => setToAmountStr(e.target.value)} />
          </Field>
        )}

        {accounts === null ? (
          <div className="space-y-3"><Skeleton className="h-11" /><Skeleton className="h-24" /></div>
        ) : accounts.length === 0 ? (
          <p className="rounded-xl bg-warning-soft p-3 text-sm text-warning">{t("te.noAccount")}</p>
        ) : (
          <>
            {tab === "transfer" ? (
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                <Field label={t("te.from")} htmlFor="from">
                  <Select id="from" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
                <ArrowRight className="mb-3 h-5 w-5 text-slate-400" />
                <Field label={t("te.to")} htmlFor="to">
                  <Select id="to" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                    <option value="">{t("te.pick")}</option>
                    {accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
              </div>
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">{t("common.category")}</p>
                <div className="grid grid-cols-4 gap-2">
                  {visibleCategories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategoryId(c.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center text-[11px] font-medium leading-tight transition",
                        categoryId === c.id
                          ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-200"
                          : "border-transparent hover:bg-slate-50 dark:hover:bg-slate-800",
                      )}
                    >
                      <IconBadge icon={c.icon} color={c.color} size="sm" />
                      <span className="line-clamp-2">{categoryLabel(c, categories)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === "transfer" && toAccountId && (
              <TransferExtras from={accountId} to={toAccountId} amount={amount} accounts={accounts} pockets={pockets}
                destPocket={destPocket} onDestPocket={setDestPocket} reservationIds={reservationIds} onReservationIds={setReservationIds} />
            )}

            {tab !== "transfer" && (
              <Field label={t("te.sourceAccount")} htmlFor="account" hint={selectedAccount ? t("te.balanceHint", { amt: formatRupiah(selectedAccount.balance) }) : undefined}>
                <Select id="account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </Field>
            )}

            {showAlloc && selectedAccount && (
              <AllocationPicker account={selectedAccount} pockets={pockets} amount={amount} method={allocMethod} onMethod={setAllocMethod}
                pocketId={allocPocket} onPocket={setAllocPocket} overdraw={allocOverdraw} onOverdraw={setAllocOverdraw} />
            )}
            {showReserve && <ReservePicker amount={amount} accounts={accounts} pockets={pockets} onChange={(l, e) => { setReserve(l); setReserveErr(e); }} />}

            <div className="grid grid-cols-2 gap-3">
              <Field label={t("common.date")} htmlFor="date">
                <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label={t("te.time")} htmlFor="time">
                <Input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </Field>
            </div>

            <Field label={t("te.desc")} htmlFor="desc">
              <Input
                id="desc"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tab === "expense" ? t("te.ph.expense") : tab === "income" ? t("te.ph.income") : t("te.ph.transfer")}
              />
            </Field>

            {tab === "transfer" && (
              <Field label={t("te.fee")} htmlFor="fee" hint={t("te.feeHint")}>
                <Input id="fee" inputMode="numeric" value={formatAmountInput(fee)} onChange={(e) => setFee(parseAmount(e.target.value))} placeholder="0" />
              </Field>
            )}

            <button type="button" onClick={() => setShowMore((s) => !s)} className="flex items-center gap-1 text-sm font-medium text-slate-500">
              <ChevronDown className={cn("h-4 w-4 transition", showMore && "rotate-180")} /> {t("te.more")}
            </button>
            {showMore && (
              <div className="space-y-3">
                {tab !== "transfer" && (
                  <Field label={t("te.method")} htmlFor="pm">
                    <Select id="pm" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{t(m.label)}</option>)}
                    </Select>
                  </Field>
                )}
                <Field label={t("common.note")} htmlFor="note">
                  <Textarea id="note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
              </div>
            )}
          </>
        )}

        <Button onClick={save} loading={saving} disabled={!accounts?.length} className="w-full">{editTx ? t("te.saveChanges") : t("common.save")}</Button>
      </div>
    </Modal>
  );
}
