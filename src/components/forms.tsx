"use client";
import { useCallback, useEffect, useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { formatAmountInput, parseAmount } from "@/lib/format";
import type { AccountBalance, Category, Pocket } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Tombol bantu di bawah kolom nominal: keyboard angka bawaan HP tidak punya "00"/"000". Menambah nol di belakang angka yang sudah
 * diketik (satuan 0, ratusan 00, ribuan 000) dan menghapus angka terakhir. Tombol tidak mengambil fokus, sehingga keyboard tetap terbuka.
 */
export function ZeroKeys({ value, onChange, max = 1e13, className }: { value: number; onChange: (n: number) => void; max?: number; className?: string }) {
  const t = useT();
  const add = (zeros: number) => { if (value > 0) onChange(Math.min(value * 10 ** zeros, max)); };
  const keys = [
    { label: "0", aria: "amt.zero1", act: () => add(1) },
    { label: "00", aria: "amt.zero2", act: () => add(2) },
    { label: "000", aria: "amt.zero3", act: () => add(3) },
    { label: "⌫", aria: "amt.back", act: () => onChange(Math.floor(value / 10)) },
  ] as const;
  return (
    <div className={cn("flex gap-2", className)} data-testid="zero-keys">
      {keys.map((k) => (
        <button key={k.label} type="button" tabIndex={-1} aria-label={t(k.aria)} data-testid={`zero-${k.label}`}
          onMouseDown={(e) => e.preventDefault()} onClick={k.act}
          className="tabular h-9 flex-1 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 active:scale-[0.97] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700">
          {k.label}
        </button>
      ))}
    </div>
  );
}

/** Input nominal rupiah dengan pemisah ribuan. */
export function AmountField({ id, label, value, onChange, hint, autoFocus }: {
  id: string; label: string; value: number; onChange: (n: number) => void; hint?: string; autoFocus?: boolean;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">Rp</span>
        <Input id={id} inputMode="numeric" className="pl-10 tabular" placeholder="0" autoFocus={autoFocus}
          value={formatAmountInput(value)} onChange={(e) => onChange(parseAmount(e.target.value))} />
      </div>
      <ZeroKeys value={value} onChange={onChange} className="mt-2" />
    </Field>
  );
}

export function AccountSelect({ id, label, accounts, value, onChange, noneLabel, hint, exclude }: {
  id: string; label: string; accounts: AccountBalance[]; value: string; onChange: (v: string) => void;
  noneLabel?: string; hint?: string; exclude?: string;
}) {
  const t = useT();
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {noneLabel !== undefined && <option value="">{noneLabel}</option>}
        {noneLabel === undefined && !value && <option value="">{t("acc.selectAccount")}</option>}
        {accounts.filter((a) => a.id !== exclude).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
    </Field>
  );
}

/** Rekening aktif + kategori; dimuat ulang saat ada data berubah. */
export function useRef2(all = false) {
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pockets, setPockets] = useState<Pocket[]>([]);
  const [ready, setReady] = useState(false);
  const load = useCallback(() => {
    api<{ accounts: AccountBalance[]; categories: Category[]; pockets?: Pocket[] }>("/api/ref", { query: all ? { all: 1 } : undefined })
      .then((d) => { setAccounts(d.accounts); setCategories(d.categories); setPockets(d.pockets ?? []); })
      .catch(() => {})
      .finally(() => setReady(true));
  }, [all]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);
  return { accounts, categories, pockets, ready, reload: load };
}

export function Segmented<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} role="tablist">
      {items.map((i) => (
        <button key={i.key} role="tab" aria-selected={value === i.key} onClick={() => onChange(i.key)}
          className={cn("rounded-lg py-2 text-sm font-semibold", value === i.key ? "bg-white shadow-sm dark:bg-slate-700" : "text-slate-600 dark:text-slate-400")}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function DueBadge({ label, tone }: { label: string; tone: "late" | "soon" | "ok" }) {
  const cls = {
    late: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
    soon: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
    ok: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  }[tone];
  return <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", cls)}>{label}</span>;
}
