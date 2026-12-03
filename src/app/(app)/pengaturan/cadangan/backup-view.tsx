"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, Download, ShieldAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardTitle, Field, Input, Modal } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { formatDateTime } from "@/lib/format";
import { friendlyError } from "@/lib/utils";

const LABEL: Record<string, string> = {
  accounts: "Rekening", categories: "Kategori", transactions: "Transaksi", transfers: "Transfer", debts: "Utang/piutang", debt_payments: "Pembayaran utang",
  bills: "Tagihan", subscriptions: "Langganan", budgets: "Anggaran", savings_goals: "Target tabungan", savings_movements: "Setoran tabungan", import_history: "Riwayat impor",
};
const MAX_FILE = 60_000_000;

/** Kompres di browser agar cadangan besar tetap muat dalam batas ukuran permintaan server. */
async function gzip(text: string): Promise<Blob | null> {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

interface Loaded { text: string; exportedAt: string | null; counts: [string, number][] }

export function BackupView() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [confirmText, setConfirmText] = useState("");

  async function download() {
    setBusy("backup");
    try {
      const res = await fetch("/api/backup", { credentials: "same-origin" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Gagal membuat cadangan");
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "cadangan-keuangan.json";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast.success("Cadangan diunduh. Simpan di tempat yang aman.");
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(null);
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE) return toast.error("Berkas terlalu besar.");
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (json?.format !== "sft-backup" || typeof json.tables !== "object") throw new Error("Ini bukan berkas cadangan Smart Finance Tracker.");
      const counts = Object.keys(LABEL).map((k) => [k, Array.isArray(json.tables[k]) ? json.tables[k].length : 0] as [string, number]);
      setLoaded({ text, exportedAt: json.exported_at ?? null, counts });
      setConfirmText("");
    } catch (e) {
      toast.error(e instanceof SyntaxError ? "Berkas bukan JSON yang valid." : friendlyError(e));
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function restore() {
    if (!loaded) return;
    setBusy("restore");
    try {
      const gz = await gzip(loaded.text);
      const res = await fetch("/api/backup/restore?confirm=replace", {
        method: "POST", credentials: "same-origin",
        headers: { "content-type": "application/json", ...(gz ? { "x-sft-gzip": "1" } : {}) },
        body: gz ?? loaded.text,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(json.error ?? "Pemulihan gagal", res.status);
      toast.success("Data berhasil dipulihkan.");
      setLoaded(null);
      emitDataChanged();
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(null);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Kembali"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="flex-1 text-xl font-bold">Cadangan & Pemulihan</h1>
      </div>

      <Card>
        <CardTitle>Unduh cadangan</CardTitle>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Simpan seluruh data Anda (rekening, transaksi, transfer, utang, tagihan, langganan, anggaran, target tabungan, kategori) ke satu berkas JSON.</p>
        <Button onClick={download} loading={busy === "backup"} className="w-full sm:w-auto"><Download className="h-4 w-4" /> Unduh cadangan (.json)</Button>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-500">
          <li>Berkas berisi data keuangan Anda dalam bentuk teks biasa — simpan di tempat aman dan jangan dibagikan.</li>
          <li>Foto struk/lampiran tidak ikut dicadangkan.</li>
        </ul>
      </Card>

      <Card>
        <CardTitle>Pulihkan dari cadangan</CardTitle>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Mengembalikan data dari berkas cadangan. <strong>Seluruh data saat ini akan diganti</strong> dengan isi berkas.</p>
        <input ref={fileRef} id="bk-file" type="file" accept=".json,application/json" className="sr-only" aria-label="Pilih berkas cadangan" onChange={(e) => pick(e.target.files?.[0])} />
        <label htmlFor="bk-file" className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Upload className="h-4 w-4" /> Pilih berkas cadangan</label>
        <p className="mt-3 text-xs text-slate-500">Disarankan mengunduh cadangan data saat ini terlebih dahulu. Jika pemulihan gagal di tengah jalan, data lama tetap utuh.</p>
      </Card>

      <Modal open={!!loaded} onClose={() => setLoaded(null)} title="Pulihkan data?">
        {loaded && (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>Semua data Anda saat ini (rekening, transaksi, dll.) akan <strong>dihapus dan diganti</strong> dengan isi cadangan ini.</p>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-semibold">Isi berkas{loaded.exportedAt ? ` · dibuat ${formatDateTime(loaded.exportedAt)}` : ""}</p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {loaded.counts.map(([k, n]) => <li key={k} className="flex justify-between"><span className="text-slate-500">{LABEL[k]}</span><span className="tabular font-medium">{n}</span></li>)}
              </ul>
            </div>
            <Field label="Ketik GANTI untuk melanjutkan" htmlFor="bk-confirm">
              <Input id="bk-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => setLoaded(null)} disabled={busy === "restore"}>Batal</Button>
              <Button variant="danger" onClick={restore} loading={busy === "restore"} disabled={confirmText.trim().toUpperCase() !== "GANTI"}>Pulihkan</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
