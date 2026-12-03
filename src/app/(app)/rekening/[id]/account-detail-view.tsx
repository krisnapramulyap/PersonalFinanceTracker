"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowLeftRight, Pencil, Power, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { AccountForm, ACCOUNT_TYPE_LABEL } from "@/components/account-form";
import { ACCOUNT_TYPE_ICON, IconBadge } from "@/components/category-icon";
import { useRef2 } from "@/components/forms";
import { TransactionModal } from "@/components/transaction-modal";
import { TransferModal } from "@/components/transfer-modal";
import { TxDetailModal } from "@/components/tx-detail-modal";
import { TxLeadIcon } from "@/components/tx-row";
import { Button, Card, ConfirmDialog, EmptyState, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { KIND_LABEL, KIND_SIGN, type AccountBalance, type TxDetail } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

interface Detail {
  account: AccountBalance;
  summary: { income: number; expense: number; transfer_in: number; transfer_out: number };
}
const PAGE = 30;

export function AccountDetailView({ id }: { id: string }) {
  const router = useRouter();
  const { accounts } = useRef2(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [rows, setRows] = useState<TxDetail[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TxDetail | null>(null);
  const [editingTx, setEditingTx] = useState<TxDetail | null>(null);
  const [editing, setEditing] = useState<Partial<AccountBalance> | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, t] = await Promise.all([
        api<Detail>(`/api/accounts/${id}`),
        api<{ rows: TxDetail[]; total: number }>("/api/transactions", { query: { account: id, limit: PAGE } }),
      ]);
      setDetail(d); setRows(t.rows); setTotal(t.total);
    } catch (e) {
      toast.error(friendlyError(e));
    }
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  async function more() {
    try {
      const t = await api<{ rows: TxDetail[]; total: number }>("/api/transactions", { query: { account: id, limit: PAGE, offset: rows.length } });
      setRows((r) => [...r, ...t.rows]);
    } catch (e) { toast.error(friendlyError(e)); }
  }

  async function toggleActive() {
    if (!detail) return;
    try {
      await api(`/api/accounts/${id}`, { method: "PATCH", body: { is_active: !detail.account.is_active } });
      toast.success(detail.account.is_active ? "Rekening dinonaktifkan." : "Rekening diaktifkan.");
      load();
    } catch (e) { toast.error(friendlyError(e)); }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/accounts/${id}`, { method: "DELETE" });
    } catch (e) {
      setBusy(false); setDeleting(false);
      return toast.error(friendlyError(e));
    }
    toast.success("Rekening dihapus.");
    router.replace("/rekening");
  }

  if (loading) return <div className="mx-auto max-w-3xl space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;
  if (!detail) return <EmptyState icon={<Wallet className="h-6 w-6" />} title="Rekening tidak ditemukan" action={<Link href="/rekening"><Button>Kembali</Button></Link>} />;
  const a = detail.account;
  const s = detail.summary;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/rekening" className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Kembali"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{a.name}</h1>
        <button onClick={() => setEditing(a)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Ubah rekening"><Pencil className="h-4 w-4" /></button>
      </div>

      <Card>
        <div className="flex items-center gap-3">
          <IconBadge icon={ACCOUNT_TYPE_ICON[a.type]} color={a.color} size="lg" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">{ACCOUNT_TYPE_LABEL[a.type]}{!a.is_active && " · Nonaktif"}</p>
            <p className="tabular text-2xl font-bold">{formatRupiah(a.balance)}</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="Saldo awal" value={a.initial_balance} />
          <Stat label="Pemasukan" value={s.income} tone="text-income dark:text-income-dark" />
          <Stat label="Pengeluaran" value={s.expense} tone="text-expense dark:text-expense-dark" />
          <Stat label="Transfer masuk − keluar" value={Number(s.transfer_in) - Number(s.transfer_out)} tone="text-transfer dark:text-transfer-dark" />
        </dl>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Button variant="secondary" onClick={() => setTransfer(true)} disabled={!a.is_active || accounts.length < 2}><ArrowLeftRight className="h-4 w-4" /> Transfer</Button>
          <Button variant="secondary" onClick={toggleActive}><Power className="h-4 w-4" /> {a.is_active ? "Nonaktifkan" : "Aktifkan"}</Button>
          <Button variant="secondary" className="col-span-2 text-red-600 sm:col-span-1" onClick={() => setDeleting(true)}><Trash2 className="h-4 w-4" /> Hapus</Button>
        </div>
      </Card>

      <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">Riwayat ({total})</h2>
      <Card className="p-0 sm:p-0">
        {rows.length === 0 ? <EmptyState icon={<Wallet className="h-5 w-5" />} title="Belum ada transaksi di rekening ini" /> : (
          <ul className="divide-y divide-slate-100 px-3 dark:divide-slate-800">
            {rows.map((tx) => (
              <li key={tx.id}>
                <button onClick={() => setSelected(tx)} className="flex w-full items-center gap-3 py-3 text-left">
                  <TxLeadIcon tx={tx} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{tx.description || tx.category_name || KIND_LABEL[tx.kind]}</p>
                    <p className="truncate text-xs text-slate-500">{KIND_LABEL[tx.kind]} · {formatDateTime(tx.occurred_at)}</p>
                  </div>
                  <p className={cn("tabular shrink-0 text-sm font-semibold", KIND_SIGN[tx.kind] > 0 ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>
                    {KIND_SIGN[tx.kind] > 0 ? "+" : "−"}{formatRupiah(tx.amount)}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {rows.length < total && <Button variant="secondary" className="w-full" onClick={more}>Muat lebih banyak ({total - rows.length} lagi)</Button>}

      <TxDetailModal tx={selected} onClose={() => setSelected(null)} onEdit={(tx) => { setSelected(null); setEditingTx(tx); }} />
      <TransactionModal open={!!editingTx} editTx={editingTx} onClose={() => setEditingTx(null)} />
      <AccountForm value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <TransferModal open={transfer} onClose={() => setTransfer(false)} accounts={accounts} defaultFrom={id} onDone={load} />
      <ConfirmDialog open={deleting} danger loading={busy} title={`Hapus rekening "${a.name}"?`} confirmLabel="Hapus"
        message={a.tx_count > 0 ? "Rekening ini sudah punya transaksi, sehingga tidak bisa dihapus. Gunakan Nonaktifkan agar riwayat tetap utuh." : "Rekening belum dipakai dan akan dihapus permanen."}
        onConfirm={remove} onCancel={() => setDeleting(false)} />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-slate-500">{label}</dt>
      <dd className={cn("tabular truncate font-semibold", tone)}>{formatRupiah(value)}</dd>
    </div>
  );
}
