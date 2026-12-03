"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AccountSelect, AmountField } from "@/components/forms";
import { Button, Field, Input, Modal } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { toDateInput, toTimeInput } from "@/lib/periods";
import type { AccountBalance } from "@/lib/types";
import { friendlyError, newClientRef } from "@/lib/utils";

export interface PayTarget {
  endpoint: string;          // mis. /api/bills/:id/pay
  title: string;             // nama tagihan / langganan
  amount: number;
  periodDate: string;        // periode yang dibayar (YYYY-MM-DD)
  accountId: string | null;
  hint?: string;
}

/** Konfirmasi pembayaran tagihan / langganan -> tercatat sebagai pengeluaran. */
export function PayModal({ target, accounts, onClose, onPaid }: {
  target: PayTarget | null; accounts: AccountBalance[]; onClose: () => void; onPaid: () => void;
}) {
  const t = useT();
  const [amount, setAmount] = useState(0);
  const [account, setAccount] = useState("");
  const [date, setDate] = useState(toDateInput(new Date()));
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  useEffect(() => {
    if (!target) return;
    setAmount(target.amount);
    setAccount(target.accountId ?? accounts[0]?.id ?? "");
    setDate(toDateInput(new Date()));
    setRef(newClientRef());
  }, [target, accounts]);

  async function pay() {
    if (!target) return;
    if (!account) return toast.error(t("pay.pickAccount"));
    if (amount <= 0) return toast.error(t("pay.amountPos"));
    setSaving(true);
    try {
      const time = date === toDateInput(new Date()) ? toTimeInput(new Date()) : "12:00";
      await api(target.endpoint, { body: { account_id: account, amount, paid_at: new Date(`${date}T${time}`).toISOString(), client_ref: ref } });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success(t("pay.recorded"));
    emitDataChanged();
    onPaid();
    onClose();
  }

  return (
    <Modal open={!!target} onClose={onClose} title={t("pay.title", { name: target?.title ?? "" })}>
      <div className="space-y-4">
        {target && <p className="text-sm text-slate-600 dark:text-slate-300">{t("pay.period", { date: formatDate(target.periodDate), amt: formatRupiah(target.amount) })}</p>}
        <AmountField id="pay-amount" label={t("pay.amount")} value={amount} onChange={setAmount} hint={t("pay.amountHint")} />
        <AccountSelect id="pay-acc" label={t("pay.fromAcc")} accounts={accounts} value={account} onChange={setAccount} />
        <Field label={t("pay.date")} htmlFor="pay-date"><Input id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {target?.hint && <p className="text-xs text-slate-500">{target.hint}</p>}
        <Button className="w-full" onClick={pay} loading={saving}>{t("pay.now")}</Button>
      </div>
    </Modal>
  );
}
