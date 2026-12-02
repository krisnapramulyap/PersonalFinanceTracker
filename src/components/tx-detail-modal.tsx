"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { TxLeadIcon } from "@/components/tx-row";
import { Button, ConfirmDialog, Modal } from "@/components/ui";
import { emitDataChanged } from "@/lib/events";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { getSupabase } from "@/lib/supabase/client";
import { KIND_LABEL, KIND_SIGN, PAYMENT_METHOD_LABEL, SOURCE_LABEL, type TxDetail } from "@/lib/types";
import { friendlyError } from "@/lib/utils";

export function TxDetailModal({ tx, onClose, onEdit }: { tx: TxDetail | null; onClose: () => void; onEdit: (tx: TxDetail) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<{ id: string; name: string; url: string }[]>([]);

  useEffect(() => {
    setFiles([]);
    if (!tx || !tx.attachment_count) return;
    const supabase = getSupabase();
    (async () => {
      const { data } = await supabase.from("attachments").select("id, storage_path, file_name").eq("transaction_id", tx.id);
      const out: { id: string; name: string; url: string }[] = [];
      for (const a of data ?? []) {
        const { data: signed } = await supabase.storage.from("attachments").createSignedUrl(a.storage_path, 300);
        if (signed?.signedUrl) out.push({ id: a.id, name: a.file_name ?? "Lampiran", url: signed.signedUrl });
      }
      setFiles(out);
    })();
  }, [tx]);

  if (!tx) return null;
  const editable = tx.kind === "income" || tx.kind === "expense";
  const isDebt = !!tx.debt_id;
  const sign = KIND_SIGN[tx.kind] > 0 ? "+" : "−";

  async function remove() {
    if (!tx) return;
    setBusy(true);
    const { error } = await getSupabase().rpc("delete_transaction", { p_id: tx.id });
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    toast.success(tx.transfer_id ? "Transfer dihapus (kedua rekening dikembalikan)." : "Transaksi dihapus.");
    setConfirm(false);
    emitDataChanged();
    onClose();
  }

  const rows: [string, string | null][] = [
    ["Jenis", KIND_LABEL[tx.kind]],
    ["Rekening", tx.account_name],
    ["Kategori", tx.category_name],
    ["Waktu", formatDateTime(tx.occurred_at)],
    ["Toko / pihak", tx.merchant],
    ["Metode bayar", tx.payment_method ? PAYMENT_METHOD_LABEL[tx.payment_method] ?? tx.payment_method : null],
    ["Dicatat via", SOURCE_LABEL[tx.source]],
    ["Catatan", tx.note],
  ];

  return (
    <>
      <Modal open onClose={onClose} title="Detail transaksi">
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <TxLeadIcon tx={tx} />
            <p className="text-sm text-slate-500">{tx.description || tx.category_name || KIND_LABEL[tx.kind]}</p>
            <p className="tabular text-3xl font-bold">{sign}{formatRupiah(tx.amount)}</p>
          </div>
          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {tx.items && tx.items.length > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-semibold">Rincian barang</p>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
                {tx.items.map((it, i) => (
                  <li key={i} className="flex justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 truncate">{it.qty}× {it.name}</span>
                    <span className="tabular shrink-0">{formatRupiah(it.price * (it.qty || 1))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {files.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold">Lampiran</p>
              {files.map((f) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-brand-700 hover:underline dark:text-brand-400">
                  <ExternalLink className="h-4 w-4" /> {f.name}
                </a>
              ))}
            </div>
          )}
          {isDebt && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">Transaksi ini terhubung dengan utang/piutang. Ubah atau hapus dari halaman Utang & Piutang.</p>}
          {tx.transfer_id && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">Menghapus transfer akan menghapus kedua sisinya (dan biaya admin) sekaligus.</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" disabled={!editable} onClick={() => onEdit(tx)}><Pencil className="h-4 w-4" /> Ubah</Button>
            <Button variant="danger" disabled={isDebt} onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /> Hapus</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={confirm} danger loading={busy} title="Hapus transaksi?" confirmLabel="Hapus"
        message="Saldo rekening akan dihitung ulang otomatis. Tindakan ini tidak dapat dibatalkan." onConfirm={remove} onCancel={() => setConfirm(false)} />
    </>
  );
}
