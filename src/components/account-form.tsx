"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ACCOUNT_TYPE_ICON, IconBadge } from "@/components/category-icon";
import { AmountField } from "@/components/forms";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import type { AccountBalance, AccountType } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

export const ACCOUNT_TYPE_LABEL: Record<AccountType, MsgKey> = {
  cash: "acctype.cash", bank: "acctype.bank", ewallet: "acctype.ewallet", savings: "acctype.savings", credit: "acctype.credit", investment: "acctype.investment", other: "acctype.other",
};
const COLORS = ["#059669", "#0ea5e9", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#eab308", "#64748b"];

export function AccountForm({ value, onClose, onSaved }: { value: Partial<AccountBalance> | null; onClose: () => void; onSaved: () => void }) {
  const t = useT();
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
    if (!clean) return toast.error(t("acc.nameRequired"));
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
    toast.success(t("acc.saved"));
    emitDataChanged();
    onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("acc.formEdit") : t("acc.formNew")}>
      <div className="space-y-4">
        <div className="flex justify-center"><IconBadge icon={ACCOUNT_TYPE_ICON[type]} color={color} size="lg" /></div>
        <Field label={t("acc.name")} htmlFor="ac-name">
          <Input id="ac-name" maxLength={60} placeholder={t("acc.namePh")} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label={t("common.type")} htmlFor="ac-type">
          <Select id="ac-type" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((k) => <option key={k} value={k}>{t(ACCOUNT_TYPE_LABEL[k])}</option>)}
          </Select>
        </Field>
        <AmountField id="ac-initial" label={t("acc.initial")} value={initial} onChange={setInitial}
          hint={value?.id ? t("acc.initialHintEdit") : t("acc.initialHintNew")} />
        {type === "credit" && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} /> {t("acc.negative")}</label>
        )}
        <div>
          <p className="mb-2 text-sm font-medium">{t("common.color")}</p>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={t("common.colorAria", { c })}
                className={cn("h-8 w-8 rounded-full border-2", color === c ? "border-slate-900 dark:border-white" : "border-transparent")} style={{ backgroundColor: c }} />
            ))}
          </div>
        </div>
        <Button className="w-full" onClick={save} loading={saving}>{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
