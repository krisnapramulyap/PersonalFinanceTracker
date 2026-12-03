"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ACCOUNT_TYPE_ICON, IconBadge } from "@/components/category-icon";
import { AmountField } from "@/components/forms";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import type { AccountBalance, AccountType } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  cash: "Uang tunai", bank: "Rekening bank", ewallet: "E-wallet", savings: "Tabungan", credit: "Kartu kredit", other: "Lainnya",
};
const COLORS = ["#059669", "#0ea5e9", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#eab308", "#64748b"];

export function AccountForm({ value, onClose, onSaved }: { value: Partial<AccountBalance> | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("bank");
  const [color, setColor] = useState(COLORS[0]);
  const [initial, setInitial] = useState(0);
  const [negative, setNegative] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!value) return;
    setName(value.name ?? "");
    setType(value.type ?? "bank");
    setColor(value.color ?? COLORS[0]);
    const ib = Number(value.initial_balance ?? 0);
    setInitial(Math.abs(ib));
    setNegative(ib < 0);
  }, [value]);

  async function save() {
    if (!value) return;
    const clean = name.trim();
    if (!clean) return toast.error("Nama rekening wajib diisi.");
    const body = { name: clean, type, icon: ACCOUNT_TYPE_ICON[type], color, initial_balance: negative ? -initial : initial };
    setSaving(true);
    try {
      if (value.id) await api(`/api/accounts/${value.id}`, { method: "PATCH", body });
      else await api("/api/accounts", { body });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success("Rekening tersimpan.");
    emitDataChanged();
    onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? "Ubah rekening" : "Rekening baru"}>
      <div className="space-y-4">
        <div className="flex justify-center"><IconBadge icon={ACCOUNT_TYPE_ICON[type]} color={color} size="lg" /></div>
        <Field label="Nama rekening / e-wallet" htmlFor="ac-name">
          <Input id="ac-name" maxLength={60} placeholder="mis. BCA, GoPay, Dompet" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Jenis" htmlFor="ac-type">
          <Select id="ac-type" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
        <AmountField id="ac-initial" label="Saldo awal" value={initial} onChange={setInitial}
          hint={value?.id ? "Mengubah saldo awal ikut mengubah saldo saat ini. Riwayat transaksi tidak berubah." : "Saldo saat Anda mulai mencatat. Bukan pemasukan."} />
        {type === "credit" && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} /> Saldo awal berupa tagihan (negatif)</label>
        )}
        <div>
          <p className="mb-2 text-sm font-medium">Warna</p>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Warna ${c}`}
                className={cn("h-8 w-8 rounded-full border-2", color === c ? "border-slate-900 dark:border-white" : "border-transparent")} style={{ backgroundColor: c }} />
            ))}
          </div>
        </div>
        <Button className="w-full" onClick={save} loading={saving}>Simpan</Button>
      </div>
    </Modal>
  );
}
