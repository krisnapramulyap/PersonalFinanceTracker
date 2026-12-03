"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AccountSelect, AmountField } from "@/components/forms";
import { Button, Field, Input, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatRupiah } from "@/lib/format";
import { toDateInput, toTimeInput } from "@/lib/periods";
import type { AccountBalance } from "@/lib/types";
import { friendlyError, newClientRef } from "@/lib/utils";

/** Transfer antar rekening sendiri. Biaya admin dicatat sebagai pengeluaran terpisah (bukan bagian dari transfer). */
export function TransferModal({ open, onClose, accounts, defaultFrom, onDone }: {
  open: boolean; onClose: () => void; accounts: AccountBalance[]; defaultFrom?: string; onDone?: () => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState(0);
  const [fee, setFee] = useState(0);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  useEffect(() => {
    if (!open) return;
    setFrom(defaultFrom ?? accounts[0]?.id ?? "");
    setTo(""); setAmount(0); setFee(0); setNote(""); setRef(newClientRef());
    setDate(toDateInput(new Date()));
  }, [open, defaultFrom, accounts]);

  const src = accounts.find((a) => a.id === from);

  async function save() {
    if (!from || !to) return toast.error("Pilih rekening asal dan tujuan.");
    if (from === to) return toast.error("Rekening asal dan tujuan tidak boleh sama.");
    if (amount <= 0) return toast.error("Nominal transfer harus lebih dari 0.");
    setSaving(true);
    try {
      const time = date === toDateInput(new Date()) ? toTimeInput(new Date()) : "12:00";
      await api("/api/entries", {
        body: {
          client_ref: ref, kind: "transfer", amount, account_id: from, to_account_id: to, fee: fee || null,
          occurred_at: new Date(`${date}T${time}`).toISOString(), note: note.trim() || null,
        },
      });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success("Transfer tersimpan.");
    emitDataChanged();
    onDone?.();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Transfer antar rekening">
      <div className="space-y-4">
        <AccountSelect id="tf-from" label="Dari rekening" accounts={accounts} value={from} onChange={setFrom}
          hint={src ? `Saldo ${formatRupiah(src.balance)}` : undefined} />
        <AccountSelect id="tf-to" label="Ke rekening" accounts={accounts} value={to} onChange={setTo} exclude={from} />
        <AmountField id="tf-amount" label="Nominal transfer" value={amount} onChange={setAmount} />
        <AmountField id="tf-fee" label="Biaya admin (opsional)" value={fee} onChange={setFee}
          hint="Dicatat sebagai pengeluaran terpisah dan dipotong dari rekening asal." />
        <Field label="Tanggal" htmlFor="tf-date"><Input id="tf-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Catatan (opsional)" htmlFor="tf-note"><Input id="tf-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="rounded-xl bg-transfer-soft px-3 py-2 text-xs text-transfer dark:bg-blue-950/40 dark:text-transfer-dark">
          Transfer hanya memindahkan uang antar rekening — tidak dihitung sebagai pemasukan atau pengeluaran.
        </p>
        <Button className="w-full" onClick={save} loading={saving}>Simpan transfer</Button>
      </div>
    </Modal>
  );
}
