"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AccountSelect, AmountField } from "@/components/forms";
import { TransferExtras } from "@/components/pocket-ui";
import { Button, Field, Input, Modal } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatRupiah } from "@/lib/format";
import { toDateInput, toTimeInput } from "@/lib/periods";
import type { AccountBalance, Pocket } from "@/lib/types";
import { friendlyError, newClientRef } from "@/lib/utils";

/** Transfer antar rekening sendiri. Biaya admin dicatat sebagai pengeluaran terpisah (bukan bagian dari transfer). */
export function TransferModal({ open, onClose, accounts, pockets = [], defaultFrom, onDone }: {
  open: boolean; onClose: () => void; accounts: AccountBalance[]; pockets?: Pocket[]; defaultFrom?: string; onDone?: () => void;
}) {
  const t = useT();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState(0);
  const [fee, setFee] = useState(0);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());
  const [destPocket, setDestPocket] = useState("");
  const [reservationIds, setReservationIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setFrom(defaultFrom ?? accounts[0]?.id ?? "");
    setTo(""); setDestPocket(""); setReservationIds([]); setAmount(0); setFee(0); setNote(""); setRef(newClientRef());
    setDate(toDateInput(new Date()));
  }, [open, defaultFrom, accounts]);

  const src = accounts.find((a) => a.id === from);

  async function save() {
    if (!from || !to) return toast.error(t("tf.pickBoth"));
    if (from === to) return toast.error(t("tf.same"));
    if (amount <= 0) return toast.error(t("tf.amountPos"));
    setSaving(true);
    try {
      const time = date === toDateInput(new Date()) ? toTimeInput(new Date()) : "12:00";
      await api("/api/entries", {
        body: {
          client_ref: ref, kind: "transfer", amount, account_id: from, to_account_id: to, fee: fee || null,
          occurred_at: new Date(`${date}T${time}`).toISOString(), note: note.trim() || null,
          dest_pocket_id: destPocket || null, use_reservation_ids: reservationIds.length ? reservationIds : null,
        },
      });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success(t("tf.saved"));
    emitDataChanged();
    onDone?.();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={t("tf.title")}>
      <div className="space-y-4">
        <AccountSelect id="tf-from" label={t("tf.fromAcc")} accounts={accounts} value={from} onChange={setFrom}
          hint={src ? t("tf.balance", { amt: formatRupiah(src.balance) }) : undefined} />
        <AccountSelect id="tf-to" label={t("tf.toAcc")} accounts={accounts} value={to} onChange={setTo} exclude={from} />
        <AmountField id="tf-amount" label={t("tf.amount")} value={amount} onChange={setAmount} />
        {to && (
          <TransferExtras from={from} to={to} amount={amount} accounts={accounts} pockets={pockets}
            destPocket={destPocket} onDestPocket={setDestPocket} reservationIds={reservationIds} onReservationIds={setReservationIds} />
        )}
        <AmountField id="tf-fee" label={t("te.fee")} value={fee} onChange={setFee}
          hint={t("tf.feeHint")} />
        <Field label={t("common.date")} htmlFor="tf-date"><Input id="tf-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t("tf.noteOpt")} htmlFor="tf-note"><Input id="tf-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="rounded-xl bg-transfer-soft px-3 py-2 text-xs text-transfer dark:bg-blue-950/40 dark:text-transfer-dark">
          {t("tf.info")}
        </p>
        <Button className="w-full" onClick={save} loading={saving}>{t("tf.save")}</Button>
      </div>
    </Modal>
  );
}
