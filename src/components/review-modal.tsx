"use client";
import { useEffect, useState } from "react";
import { Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { sendQueued, useSync } from "@/components/sync-provider";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { DRAFT_KIND_LABEL, draftToQueued, validateDraft, type Draft } from "@/lib/drafts";
import { emitDataChanged } from "@/lib/events";
import { formatAmountInput, formatRupiah, parseAmount } from "@/lib/format";
import type { DraftKind } from "@/lib/nlp/parse";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountBalance, Category } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const isNetwork = (e: unknown) => /fetch|network|load failed/i.test((e as Error)?.message ?? "");

export function ReviewModal({ open, initial, accounts, categories, photo, heading, onClose }: {
  open: boolean; initial: Draft[]; accounts: AccountBalance[]; categories: Category[]; photo?: Blob | null; heading?: string; onClose: () => void;
}) {
  const { userId, online, queue } = useSync();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setDrafts(initial); }, [open, initial]);

  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...p, error: undefined } : d)));

  async function attachPhoto(d: Draft) {
    if (!photo) return;
    const supabase = getSupabase();
    let txId: string | undefined;
    if (d.kind === "transfer") {
      const { data: tr } = await supabase.from("transfers").select("id").eq("client_ref", d.key).maybeSingle();
      if (tr) txId = (await supabase.from("transactions").select("id").eq("transfer_id", tr.id).eq("kind", "transfer_out").maybeSingle()).data?.id;
    } else if (!d.kind.startsWith("debt_")) {
      txId = (await supabase.from("transactions").select("id").eq("client_ref", d.key).maybeSingle()).data?.id;
    }
    if (!txId) return;
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const up = await supabase.storage.from("attachments").upload(path, photo, { contentType: "image/jpeg" });
    if (up.error) return toast.error("Transaksi tersimpan, tetapi foto gagal diunggah.");
    await supabase.from("attachments").insert({ transaction_id: txId, storage_path: path, file_name: "struk.jpg", mime_type: "image/jpeg", size_bytes: photo.size });
  }

  async function saveAll() {
    setSaving(true);
    let saved = 0, queued = 0;
    const remaining: Draft[] = [];
    for (const d of drafts) {
      const problem = validateDraft(d);
      if (problem) { remaining.push({ ...d, error: problem }); continue; }
      const item = draftToQueued(d);
      try {
        if (!online) throw new TypeError("Failed to fetch");
        await sendQueued(item);
        saved++;
        if (d.source === "ocr") await attachPhoto(d).catch(() => {});
      } catch (e) {
        if (isNetwork(e)) { await queue(item); queued++; }
        else remaining.push({ ...d, error: friendlyError(e) });
      }
    }
    setSaving(false);
    setDrafts(remaining);
    if (saved + queued > 0) {
      emitDataChanged();
      toast.success(queued && !saved ? `${queued} transaksi tersimpan di perangkat. Akan disinkronkan saat online.` : `${saved + queued} transaksi tersimpan.`);
    }
    if (remaining.length) toast.error(`${remaining.length} transaksi perlu diperbaiki.`);
    else onClose();
  }

  const cats = (kind: DraftKind) => categories.filter((c) => c.kind === (kind === "income" ? "income" : "expense"));

  return (
    <Modal open={open} onClose={onClose} title={heading ?? "Periksa sebelum disimpan"} wide>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">Hasil ini perkiraan otomatis. Periksa dan perbaiki bila perlu — belum ada yang tersimpan.</p>

        {drafts.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Tidak ada transaksi.</p>}

        {drafts.map((d, idx) => (
          <section key={d.key} className={cn("space-y-3 rounded-2xl border p-3.5", d.error ? "border-red-300 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20" : "border-slate-200 dark:border-slate-700")}>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold dark:bg-slate-800">{idx + 1}</span>
              <Select aria-label="Jenis transaksi" value={d.kind} className="flex-1"
                onChange={(e) => patch(d.key, { kind: e.target.value as DraftKind, categoryId: "" })}>
                {(Object.keys(DRAFT_KIND_LABEL) as DraftKind[]).map((k) => <option key={k} value={k}>{DRAFT_KIND_LABEL[k]}</option>)}
              </Select>
              <button onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))} className="rounded-lg p-2.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label="Buang transaksi ini">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {d.error && <p className="flex items-start gap-1.5 text-sm text-red-600 dark:text-red-400"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {d.error}</p>}

            <Field label="Nominal (Rp)">
              <Input inputMode="numeric" value={formatAmountInput(d.amount)} onChange={(e) => patch(d.key, { amount: parseAmount(e.target.value) })} placeholder="0" className="text-lg font-semibold" />
            </Field>

            {d.kind.startsWith("debt_") && (
              <Field label={d.kind === "debt_payable" || d.kind === "debt_collect" ? "Nama orang (pemberi / pembayar)" : "Nama orang"}>
                <Input value={d.person} maxLength={80} onChange={(e) => patch(d.key, { person: e.target.value })} placeholder="mis. Andi" />
              </Field>
            )}

            {(d.kind === "expense" || d.kind === "income") && (
              <Field label="Kategori">
                <Select value={d.categoryId} onChange={(e) => patch(d.key, { categoryId: e.target.value })}>
                  <option value="">— Pilih kategori —</option>
                  {cats(d.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            )}

            <div className={cn("grid gap-3", d.kind === "transfer" ? "sm:grid-cols-2" : "")}>
              <Field label={d.kind === "transfer" ? "Dari rekening" : d.kind === "income" || d.kind === "debt_payable" || d.kind === "debt_collect" ? "Masuk ke rekening" : "Dari rekening"}>
                <Select value={d.accountId} onChange={(e) => patch(d.key, { accountId: e.target.value })}>
                  <option value="">— Pilih rekening —</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </Field>
              {d.kind === "transfer" && (
                <Field label="Ke rekening">
                  <Select value={d.toAccountId} onChange={(e) => patch(d.key, { toAccountId: e.target.value })}>
                    <option value="">— Pilih rekening —</option>
                    {accounts.filter((a) => a.id !== d.accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </Field>
              )}
            </div>

            <Field label="Keterangan">
              <Input value={d.description} maxLength={200} onChange={(e) => patch(d.key, { description: e.target.value })} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal"><Input type="date" value={d.date} onChange={(e) => patch(d.key, { date: e.target.value })} /></Field>
              <Field label="Jam"><Input type="time" value={d.time} onChange={(e) => patch(d.key, { time: e.target.value })} /></Field>
            </div>

            {d.items && d.items.length > 0 && (
              <details className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                <summary className="cursor-pointer font-medium">Rincian barang terbaca ({d.items.length})</summary>
                <ul className="mt-2 space-y-1">
                  {d.items.map((it, i) => (
                    <li key={i} className="flex justify-between gap-3"><span className="min-w-0 truncate">{it.qty}× {it.name}</span><span className="tabular shrink-0">{formatRupiah(it.price * it.qty)}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        ))}

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={saveAll} loading={saving} disabled={drafts.length === 0}>Simpan{drafts.length > 1 ? ` (${drafts.length})` : ""}</Button>
        </div>
      </div>
    </Modal>
  );
}
