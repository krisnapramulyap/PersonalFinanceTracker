"use client";
import { useCallback, useEffect, useState } from "react";
import { HandCoins, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AccountSelect, AmountField, DueBadge, Segmented, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { dueInfo } from "@/lib/recurring";
import { cn, friendlyError, newClientRef } from "@/lib/utils";

type Dir = "payable" | "receivable";
interface Debt {
  id: string; direction: Dir; person_name: string; amount: number; paid_amount: number; remaining_amount: number;
  account_id: string | null; occurred_at: string; due_date: string | null; description: string | null; status: "unpaid" | "partial" | "paid";
}
interface Payment { id: string; amount: number; paid_at: string; note: string | null; account_name: string | null }

const COPY: Record<Dir, { tab: string; title: string; person: string; payVerb: string; total: string; empty: string }> = {
  payable: { tab: "Utang saya", title: "Utang", person: "Dipinjam dari", payVerb: "Bayar", total: "Total utang belum lunas", empty: "Tidak ada utang. 🎉" },
  receivable: { tab: "Piutang saya", title: "Piutang", person: "Dipinjamkan ke", payVerb: "Terima", total: "Total piutang belum lunas", empty: "Belum ada piutang." },
};

export function DebtsView() {
  const [dir, setDir] = useState<Dir>("payable");
  const [showPaid, setShowPaid] = useState(false);
  const [rows, setRows] = useState<Debt[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Debt | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ rows: Debt[] }>("/api/debts", { query: { direction: dir } })).rows);
    } catch (e) { toast.error(friendlyError(e)); }
  }, [dir]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useDataChanged(load);

  const active = (rows ?? []).filter((d) => d.status !== "paid");
  const paid = (rows ?? []).filter((d) => d.status === "paid");
  const totalRemaining = active.reduce((s, d) => s + Number(d.remaining_amount), 0);
  const c = COPY[dir];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Utang & Piutang</h1>
        <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Tambah</Button>
      </div>
      <Segmented items={[{ key: "payable", label: COPY.payable.tab }, { key: "receivable", label: COPY.receivable.tab }]} value={dir} onChange={setDir} />

      <Card>
        <p className="text-sm text-slate-500">{c.total}</p>
        <p className={cn("tabular mt-1 text-2xl font-bold", dir === "payable" ? "text-expense dark:text-expense-dark" : "text-income dark:text-income-dark")}>{formatRupiah(totalRemaining)}</p>
        <p className="mt-1 text-xs text-slate-500">Utang & piutang tidak dihitung sebagai pemasukan atau pengeluaran.</p>
      </Card>

      {rows === null ? <Skeleton className="h-40" /> : active.length === 0 ? (
        <Card><EmptyState icon={<HandCoins className="h-6 w-6" />} title={c.empty} action={<Button onClick={() => setAdding(true)}>Catat {c.title.toLowerCase()}</Button>} /></Card>
      ) : (
        <ul className="space-y-2">{active.map((d) => <DebtCard key={d.id} d={d} onClick={() => setOpen(d)} />)}</ul>
      )}

      {paid.length > 0 && (
        <section>
          <button onClick={() => setShowPaid((v) => !v)} className="px-1 text-sm font-medium text-brand-700 dark:text-brand-400">
            {showPaid ? "Sembunyikan" : "Lihat"} yang sudah lunas ({paid.length})
          </button>
          {showPaid && <ul className="mt-2 space-y-2 opacity-80">{paid.map((d) => <DebtCard key={d.id} d={d} onClick={() => setOpen(d)} />)}</ul>}
        </section>
      )}

      <DebtForm open={adding} defaultDir={dir} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
      <DebtDetail debt={open} onClose={() => setOpen(null)} onChanged={() => { load(); }} />
    </div>
  );
}

function DebtCard({ d, onClick }: { d: Debt; onClick: () => void }) {
  const pct = Math.min(100, Math.round((Number(d.paid_amount) / Number(d.amount)) * 100));
  const due = d.status !== "paid" ? dueInfo(d.due_date) : null;
  return (
    <li>
      <button onClick={onClick} className="w-full rounded-2xl border border-slate-200/70 bg-white p-4 text-left shadow-card hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{d.person_name}</p>
            <p className="truncate text-xs text-slate-500">{d.description || formatDate(d.occurred_at)}</p>
          </div>
          <div className="text-right">
            <p className="tabular font-semibold">{formatRupiah(d.remaining_amount)}</p>
            <p className="text-xs text-slate-500">dari {formatRupiah(d.amount)}</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>{d.status === "paid" ? "Lunas" : d.status === "partial" ? `Terbayar ${pct}%` : "Belum dibayar"}</span>
          {due && d.due_date ? <span className="flex items-center gap-1.5">Jatuh tempo {formatDate(d.due_date, { day: "numeric", month: "short" })} <DueBadge {...due} /></span> : null}
        </div>
      </button>
    </li>
  );
}

function DebtForm({ open, defaultDir, onClose, onSaved }: { open: boolean; defaultDir: Dir; onClose: () => void; onSaved: () => void }) {
  const { accounts } = useRef2(false);
  const [dir, setDir] = useState<Dir>(defaultDir);
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [due, setDue] = useState("");
  const [desc, setDesc] = useState("");
  const [moveCash, setMoveCash] = useState(false);
  const [account, setAccount] = useState("");
  const [saving, setSaving] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  useEffect(() => {
    if (!open) return;
    setDir(defaultDir); setPerson(""); setAmount(0); setDue(""); setDesc(""); setMoveCash(false);
    setDate(toDateInput(new Date())); setRef(newClientRef());
  }, [open, defaultDir]);
  useEffect(() => { if (!account && accounts[0]) setAccount(accounts[0].id); }, [accounts, account]);

  async function save() {
    if (!person.trim()) return toast.error("Nama orang wajib diisi.");
    if (amount <= 0) return toast.error("Nominal harus lebih dari 0.");
    if (moveCash && !account) return toast.error("Pilih rekening.");
    setSaving(true);
    try {
      await api("/api/debts", {
        body: {
          direction: dir, person_name: person.trim(), amount, account_id: moveCash ? account : null,
          occurred_at: new Date(`${date}T12:00`).toISOString(), due_date: due || null, description: desc.trim() || null, client_ref: ref,
        },
      });
    } catch (e) {
      setSaving(false);
      return toast.error(friendlyError(e));
    }
    setSaving(false);
    toast.success("Tersimpan.");
    emitDataChanged();
    onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} title="Catat utang / piutang">
      <div className="space-y-4">
        <Segmented items={[{ key: "payable", label: "Saya berutang" }, { key: "receivable", label: "Orang berutang ke saya" }]} value={dir} onChange={setDir} />
        <Field label={COPY[dir].person} htmlFor="db-person"><Input id="db-person" maxLength={80} value={person} onChange={(e) => setPerson(e.target.value)} autoFocus /></Field>
        <AmountField id="db-amount" label="Nominal" value={amount} onChange={setAmount} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal" htmlFor="db-date"><Input id="db-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Jatuh tempo" htmlFor="db-due"><Input id="db-due" type="date" min={date} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        </div>
        <Field label="Keterangan (opsional)" htmlFor="db-desc"><Input id="db-desc" maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={moveCash} onChange={(e) => setMoveCash(e.target.checked)} />
            <span>
              <span className="font-medium">{dir === "payable" ? "Uangnya masuk ke rekening saya" : "Uangnya keluar dari rekening saya"}</span>
              <span className="block text-xs text-slate-500">Saldo rekening ikut berubah, tetapi tidak dihitung sebagai pemasukan/pengeluaran.</span>
            </span>
          </label>
          {moveCash && <div className="mt-3"><AccountSelect id="db-acc" label="Rekening" accounts={accounts} value={account} onChange={setAccount} /></div>}
        </div>
        <Button className="w-full" onClick={save} loading={saving}>Simpan</Button>
      </div>
    </Modal>
  );
}

function DebtDetail({ debt, onClose, onChanged }: { debt: Debt | null; onClose: () => void; onChanged: () => void }) {
  const { accounts } = useRef2(false);
  const [data, setData] = useState<{ debt: Debt; payments: Payment[] } | null>(null);
  const [amount, setAmount] = useState(0);
  const [account, setAccount] = useState("");
  const [paying, setPaying] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [delPay, setDelPay] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(newClientRef());

  const id = debt?.id;
  const load = useCallback(async () => {
    if (!id) return;
    try { setData(await api(`/api/debts/${id}`)); } catch (e) { toast.error(friendlyError(e)); }
  }, [id]);
  useEffect(() => { setData(null); setAmount(0); setRef(newClientRef()); load(); }, [load]);
  useEffect(() => { if (!account && accounts[0]) setAccount(accounts[0].id); }, [accounts, account]);

  const d = data?.debt ?? debt;
  if (!d) return <Modal open={false} onClose={onClose} title="" children={null} />;
  const copy = COPY[d.direction];
  const remaining = Number(d.remaining_amount);

  async function pay(useAccount: boolean) {
    if (!d) return;
    const value = amount || remaining;
    if (value <= 0) return toast.error("Nominal harus lebih dari 0.");
    if (value > remaining) return toast.error(`Nominal melebihi sisa (${formatRupiah(remaining)}).`);
    setPaying(true);
    try {
      await api(`/api/debts/${d.id}/payments`, { body: { amount: value, account_id: useAccount ? account : null, client_ref: ref } });
    } catch (e) {
      setPaying(false);
      return toast.error(friendlyError(e));
    }
    setPaying(false);
    setAmount(0); setRef(newClientRef());
    toast.success(d.direction === "payable" ? "Pembayaran tercatat." : "Penerimaan tercatat.");
    emitDataChanged(); onChanged(); load();
  }

  async function removeDebt() {
    if (!d) return;
    setBusy(true);
    try { await api(`/api/debts/${d.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setConfirmDel(false);
    toast.success("Dihapus.");
    emitDataChanged(); onChanged(); onClose();
  }

  async function removePayment() {
    if (!delPay) return;
    setBusy(true);
    try { await api(`/api/debt-payments/${delPay.id}`, { method: "DELETE" }); } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false); setDelPay(null);
    toast.success("Pembayaran dibatalkan.");
    emitDataChanged(); onChanged(); load();
  }

  return (
    <>
      <Modal open={!!debt} onClose={onClose} title={`${copy.title} · ${d.person_name}`}>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Mini label="Total" value={d.amount} />
            <Mini label="Terbayar" value={d.paid_amount} />
            <Mini label="Sisa" value={d.remaining_amount} strong />
          </div>
          {d.due_date && d.status !== "paid" && <p className="text-sm text-slate-600 dark:text-slate-300">Jatuh tempo {formatDate(d.due_date)}</p>}
          {d.description && <p className="text-sm text-slate-600 dark:text-slate-300">{d.description}</p>}

          {remaining > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <AmountField id="dp-amount" label={`Nominal ${copy.payVerb.toLowerCase()} (kosongkan = lunas ${formatRupiah(remaining)})`} value={amount} onChange={setAmount} />
              <AccountSelect id="dp-acc" label={d.direction === "payable" ? "Dibayar dari rekening" : "Diterima di rekening"} accounts={accounts} value={account} onChange={setAccount} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button onClick={() => pay(true)} loading={paying} disabled={!account}>{copy.payVerb} {amount ? "sebagian" : "lunas"}</Button>
                <Button variant="secondary" onClick={() => pay(false)} loading={paying}>Catat tanpa kas</Button>
              </div>
              <p className="text-xs text-slate-500">&ldquo;Catat tanpa kas&rdquo; hanya mengurangi sisa; saldo rekening tidak berubah.</p>
            </div>
          )}

          <div>
            <h3 className="mb-1.5 text-sm font-semibold">Riwayat pembayaran</h3>
            {!data ? <Skeleton className="h-12" /> : data.payments.length === 0 ? <p className="text-sm text-slate-500">Belum ada pembayaran.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="tabular text-sm font-medium">{formatRupiah(p.amount)}</p>
                      <p className="truncate text-xs text-slate-500">{formatDateTime(p.paid_at)} · {p.account_name ?? "tanpa kas"}{p.note ? ` · ${p.note}` : ""}</p>
                    </div>
                    <button onClick={() => setDelPay(p)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label="Batalkan pembayaran"><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button variant="secondary" className="w-full text-red-600" onClick={() => setConfirmDel(true)}><Trash2 className="h-4 w-4" /> Hapus {copy.title.toLowerCase()} ini</Button>
        </div>
      </Modal>
      <ConfirmDialog open={confirmDel} danger loading={busy} title={`Hapus ${copy.title.toLowerCase()} ${d.person_name}?`} confirmLabel="Hapus"
        message="Seluruh riwayat pembayaran dan pergerakan kas yang terkait ikut dihapus, sehingga saldo rekening kembali seperti sebelum dicatat."
        onConfirm={removeDebt} onCancel={() => setConfirmDel(false)} />
      <ConfirmDialog open={!!delPay} danger loading={busy} title="Batalkan pembayaran?" confirmLabel="Batalkan"
        message={`Pembayaran ${delPay ? formatRupiah(delPay.amount) : ""} dibatalkan, sisa bertambah dan saldo rekening dikembalikan.`}
        onConfirm={removePayment} onCancel={() => setDelPay(null)} />
    </>
  );
}

function Mini({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={cn("tabular truncate text-sm", strong ? "font-bold" : "font-medium")}>{formatRupiah(value)}</p>
    </div>
  );
}
