"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { IconBadge } from "@/components/category-icon";
import { Button, Field, Input, Modal, Select, Skeleton, Textarea } from "@/components/ui";
import { useSync, sendQueued } from "@/components/sync-provider";
import { emitDataChanged } from "@/lib/events";
import { cacheGet, cacheSet, type QueuedTx } from "@/lib/offline";
import { formatAmountInput, formatRupiah, parseAmount } from "@/lib/format";
import { toDateInput, toTimeInput } from "@/lib/periods";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountBalance, Category, TxDetail } from "@/lib/types";
import { cn, friendlyError, newClientRef } from "@/lib/utils";

export type TxTab = "expense" | "income" | "transfer";

const TABS: { key: TxTab; label: string; active: string }[] = [
  { key: "expense", label: "Pengeluaran", active: "bg-white text-expense shadow-sm dark:bg-slate-700 dark:text-expense-dark" },
  { key: "income", label: "Pemasukan", active: "bg-white text-income shadow-sm dark:bg-slate-700 dark:text-income-dark" },
  { key: "transfer", label: "Transfer", active: "bg-white text-transfer shadow-sm dark:bg-slate-700 dark:text-transfer-dark" },
];

const PAYMENT_METHODS = [
  { value: "", label: "— Pilih —" },
  { value: "cash", label: "Tunai" },
  { value: "debit", label: "Kartu debit" },
  { value: "credit", label: "Kartu kredit" },
  { value: "transfer", label: "Transfer bank" },
  { value: "qris", label: "QRIS" },
  { value: "ewallet", label: "E-wallet" },
  { value: "other", label: "Lainnya" },
];

export function TransactionModal({ open, onClose, initialTab = "expense", editTx = null }: { open: boolean; onClose: () => void; initialTab?: TxTab; editTx?: TxDetail | null }) {
  const [tab, setTab] = useState<TxTab>(initialTab);
  const [accounts, setAccounts] = useState<AccountBalance[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const { userId, queue, online } = useSync();
  const [saving, setSaving] = useState(false);
  const [clientRef, setClientRef] = useState(newClientRef);

  // field
  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [fee, setFee] = useState(0);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [time, setTime] = useState(toTimeInput(new Date()));
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [note, setNote] = useState("");
  const [showMore, setShowMore] = useState(false);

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
    const supabase = getSupabase();
    const apply = (list: AccountBalance[], cats: Category[]) => {
      setAccounts(list);
      setCategories(cats);
      setAccountId((cur) => (list.some((a) => a.id === cur) ? cur : list[0]?.id ?? ""));
      setToAccountId((cur) => (list.some((a) => a.id === cur) ? cur : list[1]?.id ?? ""));
    };
    (async () => {
      try {
        const [acc, cat] = await Promise.all([
          supabase.from("account_balances").select("*").eq("is_active", true).order("sort_order").order("created_at"),
          supabase.from("categories").select("*").order("sort_order").order("name"),
        ]);
        if (acc.error || cat.error) throw acc.error ?? cat.error;
        const list = (acc.data ?? []) as AccountBalance[];
        const cats = (cat.data ?? []) as Category[];
        apply(list, cats);
        cacheSet(userId, "accounts", list);
        cacheSet(userId, "categories", cats);
      } catch (err) {
        // Offline / gagal jaringan: pakai salinan lokal akun ini
        const [list, cats] = await Promise.all([
          cacheGet<AccountBalance[]>(userId, "accounts"),
          cacheGet<Category[]>(userId, "categories"),
        ]);
        if (list && cats) {
          apply(list, cats);
          toast.info("Mode offline: transaksi akan disinkronkan nanti.");
        } else {
          setAccounts([]);
          toast.error(friendlyError(err));
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, editTx]);

  const visibleCategories = useMemo(() => categories.filter((c) => c.kind === tab), [categories, tab]);
  const selectedAccount = accounts?.find((a) => a.id === accountId);

  function switchTab(next: TxTab) {
    setTab(next);
    setCategoryId("");
  }

  async function save() {
    if (amount <= 0) return toast.error("Masukkan nominal terlebih dahulu.");
    if (!accountId) return toast.error("Pilih rekening.");
    const occurredAt = new Date(`${date}T${time || "00:00"}`);
    if (Number.isNaN(occurredAt.getTime())) return toast.error("Tanggal atau jam tidak valid.");

    const item: QueuedTx = {
      client_ref: clientRef,
      kind: tab,
      amount,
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
    if (tab === "transfer" && (!toAccountId || toAccountId === accountId)) return toast.error("Pilih rekening tujuan yang berbeda.");
    if (tab !== "transfer" && !categoryId) return toast.error("Pilih kategori.");

    setSaving(true);
    try {
      if (editTx) {
        const { error } = await getSupabase().from("transactions").update({
          account_id: accountId,
          category_id: categoryId,
          amount,
          occurred_at: occurredAt.toISOString(),
          description: item.description,
          note: item.note,
          payment_method: item.payment_method,
        }).eq("id", editTx.id);
        if (error) throw error;
        toast.success("Perubahan tersimpan.");
        emitDataChanged();
        onClose();
        setSaving(false);
        return;
      }
      if (!online) throw new TypeError("Failed to fetch");
      await sendQueued(item);
      toast.success(tab === "transfer" ? "Transfer tersimpan." : "Transaksi tersimpan.");
    } catch (err) {
      if (/fetch|network|load failed/i.test((err as Error).message ?? "")) {
        await queue(item); // aman dari duplikat: client_ref sama saat disinkronkan
        toast.success("Tersimpan di perangkat. Akan disinkronkan saat online.");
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
    <Modal open={open} onClose={onClose} title={editTx ? "Ubah Transaksi" : "Catat Transaksi"}>
      <div className="space-y-5">
        <div className={cn("grid gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800", editTx ? "grid-cols-1" : "grid-cols-3")} role="tablist">
          {TABS.filter((t) => !editTx || t.key === tab).map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => switchTab(t.key)}
              className={cn("rounded-lg py-2 text-sm font-semibold transition", tab === t.key ? t.active : "text-slate-500")}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-center">
          <label htmlFor="amount" className="text-xs font-medium text-slate-500">Nominal</label>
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
        </div>

        {accounts === null ? (
          <div className="space-y-3"><Skeleton className="h-11" /><Skeleton className="h-24" /></div>
        ) : accounts.length === 0 ? (
          <p className="rounded-xl bg-warning-soft p-3 text-sm text-warning">Belum ada rekening aktif. Tambahkan rekening terlebih dahulu.</p>
        ) : (
          <>
            {tab === "transfer" ? (
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                <Field label="Dari" htmlFor="from">
                  <Select id="from" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
                <ArrowRight className="mb-3 h-5 w-5 text-slate-400" />
                <Field label="Ke" htmlFor="to">
                  <Select id="to" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                    <option value="">— Pilih —</option>
                    {accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
              </div>
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Kategori</p>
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
                      <span className="line-clamp-2">{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab !== "transfer" && (
              <Field label="Rekening / sumber dana" htmlFor="account" hint={selectedAccount ? `Saldo: ${formatRupiah(selectedAccount.balance)}` : undefined}>
                <Select id="account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </Field>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal" htmlFor="date">
                <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Jam" htmlFor="time">
                <Input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </Field>
            </div>

            <Field label="Keterangan" htmlFor="desc">
              <Input
                id="desc"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tab === "expense" ? "mis. Nasi goreng" : tab === "income" ? "mis. Gaji Desember" : "mis. Isi saldo DANA"}
              />
            </Field>

            {tab === "transfer" && (
              <Field label="Biaya admin (opsional)" htmlFor="fee" hint="Dicatat sebagai pengeluaran kategori Biaya Admin.">
                <Input id="fee" inputMode="numeric" value={formatAmountInput(fee)} onChange={(e) => setFee(parseAmount(e.target.value))} placeholder="0" />
              </Field>
            )}

            <button type="button" onClick={() => setShowMore((s) => !s)} className="flex items-center gap-1 text-sm font-medium text-slate-500">
              <ChevronDown className={cn("h-4 w-4 transition", showMore && "rotate-180")} /> Detail tambahan
            </button>
            {showMore && (
              <div className="space-y-3">
                {tab !== "transfer" && (
                  <Field label="Metode pembayaran" htmlFor="pm">
                    <Select id="pm" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </Select>
                  </Field>
                )}
                <Field label="Catatan" htmlFor="note">
                  <Textarea id="note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
              </div>
            )}
          </>
        )}

        <Button onClick={save} loading={saving} disabled={!accounts?.length} className="w-full">{editTx ? "Simpan perubahan" : "Simpan"}</Button>
      </div>
    </Modal>
  );
}
