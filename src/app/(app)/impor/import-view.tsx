"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, FileUp, History, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AccountSelect, useRef2 } from "@/components/forms";
import { Button, Card, ConfirmDialog, Select, Skeleton } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { emitDataChanged } from "@/lib/events";
import { detectMapping, normalizeRows, parseCsv, suggestCategory, type Mapping } from "@/lib/import/statement";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { deviceTimeZone } from "@/lib/periods";
import { cn, friendlyError } from "@/lib/utils";

interface Row { key: number; line: number; date: string; description: string; amount: number; kind: "income" | "expense"; categoryId: string; dup: boolean; include: boolean }
interface Hist { id: string; file_name: string; row_count: number; imported_count: number; skipped_count: number; created_at: string; account_name: string | null; remaining: number }

const MAX_BYTES = 4_000_000;
const FIELDS: { key: keyof Omit<Mapping, "headerRow">; label: string }[] = [
  { key: "date", label: "Tanggal" }, { key: "description", label: "Keterangan" }, { key: "debit", label: "Debit (uang keluar)" },
  { key: "credit", label: "Kredit (uang masuk)" }, { key: "amount", label: "Nominal tunggal" }, { key: "type", label: "Jenis (CR/DB)" },
];

export function ImportView() {
  const { accounts, categories } = useRef2(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [account, setAccount] = useState("");
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<string[][] | null>(null);
  const [map, setMap] = useState<Mapping | null>(null);
  const [year, setYear] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [history, setHistory] = useState<Hist[] | null>(null);
  const [undo, setUndo] = useState<Hist | null>(null);

  useEffect(() => { if (!account && accounts[0]) setAccount(accounts[0].id); }, [accounts, account]);

  const loadHistory = useCallback(() => {
    api<{ rows: Hist[] }>("/api/import/history").then((r) => setHistory(r.rows)).catch(() => setHistory([]));
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const parsed = useMemo(() => (table && map ? normalizeRows(table, map, { defaultYear: Number(year) || undefined }) : null), [table, map, year]);

  // setiap kali hasil normalisasi berubah: bangun daftar baris + saran kategori + tandai duplikat
  useEffect(() => {
    if (!parsed || !account) { setRows([]); return; }
    let cancelled = false;
    const base: Row[] = parsed.rows.map((r, i) => ({
      key: i, line: r.line, date: r.date, description: r.description, amount: r.amount, kind: r.kind,
      categoryId: suggestCategory(r.description, r.kind, categories) ?? "", dup: false, include: true,
    }));
    setRows(base);
    if (!base.length) return;
    api<{ duplicates: boolean[] }>("/api/import/check", { body: { account_id: account, rows: base.map((r) => ({ date: r.date, kind: r.kind, amount: r.amount, description: r.description })) } })
      .then((c) => { if (!cancelled) setRows(base.map((r, i) => ({ ...r, dup: c.duplicates[i], include: !c.duplicates[i] }))); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [parsed, account, categories]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setResult(null);
    if (file.size > MAX_BYTES) return toast.error("Ukuran berkas maksimal 4 MB.");
    const lower = file.name.toLowerCase();
    setBusy(true);
    try {
      let t: string[][];
      if (lower.endsWith(".csv") || lower.endsWith(".txt")) t = parseCsv(await file.text());
      else if (lower.endsWith(".xlsx")) {
        const res = await fetch("/api/import/parse", { method: "POST", body: file, credentials: "same-origin" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new ApiError(json.error ?? "Gagal membaca berkas", res.status);
        t = json.rows;
        if (json.truncated) toast.warning("Berkas besar: hanya 5.000 baris pertama yang dibaca.");
      } else throw new Error("Format tidak didukung. Gunakan .csv atau .xlsx.");
      if (!t.length) throw new Error("Berkas kosong.");
      const m = detectMapping(t);
      setFileName(file.name); setTable(t); setMap(m);
      if (m.date < 0 || (m.debit < 0 && m.credit < 0 && m.amount < 0)) toast.warning("Kolom belum terdeteksi otomatis. Pilih kolom di bagian \"Kolom\".");
    } catch (e) {
      toast.error(friendlyError(e));
    }
    setBusy(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  function reset() { setTable(null); setMap(null); setRows([]); setFileName(""); setResult(null); setYear(""); }

  const chosen = rows.filter((r) => r.include);
  const totals = useMemo(() => ({
    income: chosen.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0),
    expense: chosen.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0),
  }), [chosen]);

  async function commit() {
    if (!chosen.length) return toast.error("Pilih minimal satu baris.");
    setBusy(true);
    try {
      const r = await api<{ imported: number; skipped: number }>("/api/import/commit", {
        body: { account_id: account, file_name: fileName, tz: deviceTimeZone(), rows: chosen.map((x) => ({ date: x.date, kind: x.kind, amount: x.amount, description: x.description, category_id: x.categoryId || null })) },
      });
      setResult(r); setTable(null); setMap(null); setRows([]);
      emitDataChanged(); loadHistory();
      toast.success(`${r.imported} transaksi diimpor.`);
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }

  async function doUndo() {
    if (!undo) return;
    setBusy(true);
    try {
      const r = await api<{ removed: number }>(`/api/import/${undo.id}`, { method: "DELETE" });
      toast.success(`Impor dibatalkan (${r.removed} transaksi dihapus).`);
      emitDataChanged(); loadHistory();
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false); setUndo(null);
  }

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const colName = (i: number) => (table && map && map.headerRow >= 0 && table[map.headerRow][i]) || `Kolom ${i + 1}`;
  const colCount = table ? Math.max(...table.slice(0, 30).map((r) => r.length)) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-bold">Import Mutasi</h1>

      {result && (
        <Card className="border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
            <div className="text-sm">
              <p className="font-semibold">{result.imported} transaksi berhasil diimpor</p>
              {result.skipped > 0 && <p className="text-slate-600 dark:text-slate-300">{result.skipped} baris dilewati karena sudah pernah diimpor.</p>}
              <div className="mt-2 flex gap-3"><Link href="/transaksi" className="font-semibold text-brand-700 dark:text-brand-400">Lihat transaksi →</Link><button onClick={reset} className="font-semibold text-brand-700 dark:text-brand-400">Impor berkas lain</button></div>
            </div>
          </div>
        </Card>
      )}

      {!table && (
        <Card>
          <div className="space-y-4">
            <AccountSelect id="im-acc" label="Rekening tujuan" accounts={accounts} value={account} onChange={setAccount} hint="Pilih rekening yang mutasinya akan diimpor." />
            <input ref={fileInput} type="file" accept=".csv,.txt,.xlsx" className="sr-only" id="im-file" aria-label="Pilih berkas mutasi" onChange={(e) => onFile(e.target.files?.[0])} />
            <label htmlFor="im-file" className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-8 text-center hover:border-brand-400 dark:border-slate-700", busy && "pointer-events-none opacity-60")}>
              <Upload className="h-7 w-7 text-slate-400" />
              <span className="text-sm font-semibold">{busy ? "Membaca berkas…" : "Pilih berkas mutasi (.csv atau .xlsx)"}</span>
              <span className="text-xs text-slate-500">Maksimal 4 MB. CSV dibaca di perangkat Anda; .xlsx diproses sementara di server dan tidak disimpan.</span>
            </label>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
              <li>Unduh mutasi dari internet/mobile banking dalam format CSV atau Excel.</li>
              <li>Anda dapat memeriksa dan mengubah setiap baris sebelum disimpan. Baris yang sudah pernah diimpor ditandai dan dilewati.</li>
              <li>Jika mutasi memuat transfer antar rekening Anda sendiri, hilangkan centang barisnya agar tidak terhitung sebagai pemasukan/pengeluaran — catat lewat menu Transfer.</li>
            </ul>
          </div>
        </Card>
      )}

      {table && map && (
        <>
          <Card>
            <div className="flex items-center gap-2">
              <FileUp className="h-5 w-5 text-slate-500" />
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{fileName}</p>
              <Button variant="secondary" className="h-9" onClick={reset}>Ganti</Button>
            </div>
            <AccountSelect id="im-acc2" label="Rekening tujuan" accounts={accounts} value={account} onChange={setAccount} />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-brand-700 dark:text-brand-400">Kolom terdeteksi (ubah bila salah)</summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FIELDS.map((f) => (
                  <label key={f.key} className="block text-xs font-medium text-slate-600 dark:text-slate-300">{f.label}
                    <Select className="mt-1 h-10" value={map[f.key]} onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })} aria-label={f.label}>
                      <option value={-1}>— tidak ada —</option>
                      {Array.from({ length: colCount }, (_, i) => <option key={i} value={i}>{colName(i)}</option>)}
                    </Select>
                  </label>
                ))}
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Baris judul (0 = tanpa judul)
                  <Select className="mt-1 h-10" value={map.headerRow + 1} onChange={(e) => setMap({ ...map, headerRow: Number(e.target.value) - 1 })} aria-label="Baris judul">
                    {Array.from({ length: Math.min(table.length, 26) }, (_, i) => <option key={i} value={i}>{i === 0 ? "Tanpa judul" : `Baris ${i}`}</option>)}
                  </Select>
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Tahun (jika tanggal tanpa tahun)
                  <input className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800" inputMode="numeric" maxLength={4} placeholder="mis. 2025" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} />
                </label>
              </div>
            </details>
          </Card>

          {!parsed ? <Skeleton className="h-40" /> : (
            <>
              <Card>
                <p className="text-sm"><span className="font-semibold">{parsed.rows.length}</span> baris terbaca
                  {parsed.skipped.length > 0 && <>, <span className="text-orange-600">{parsed.skipped.length} dilewati</span></>}
                  {rows.some((r) => r.dup) && <>, <span className="text-slate-500">{rows.filter((r) => r.dup).length} sudah pernah diimpor</span></>}.</p>
                <p className="mt-1 text-xs text-slate-500">Terpilih {chosen.length}: pemasukan <span className="text-income dark:text-income-dark">{formatRupiah(totals.income)}</span> · pengeluaran <span className="text-expense dark:text-expense-dark">{formatRupiah(totals.expense)}</span></p>
                <div className="mt-2 flex gap-3 text-xs font-semibold text-brand-700 dark:text-brand-400">
                  <button onClick={() => setRows((rs) => rs.map((r) => ({ ...r, include: true })))}>Pilih semua</button>
                  <button onClick={() => setRows((rs) => rs.map((r) => ({ ...r, include: false })))}>Kosongkan</button>
                </div>
                {parsed.skipped.length > 0 && (
                  <details className="mt-2 text-xs text-slate-500">
                    <summary className="cursor-pointer">Lihat baris yang dilewati</summary>
                    <ul className="mt-1 space-y-0.5">{parsed.skipped.slice(0, 30).map((s) => <li key={s.line} className="truncate">Baris {s.line}: {s.reason} — {s.raw}</li>)}</ul>
                  </details>
                )}
              </Card>

              {rows.length === 0 ? <Card><p className="text-sm text-slate-500">Tidak ada baris yang bisa dibaca. Periksa pilihan kolom di atas.</p></Card> : (
                <ul className="space-y-2">
                  {rows.map((r) => (
                    <li key={r.key} className={cn("rounded-2xl border bg-white p-3 dark:bg-slate-900", r.include ? "border-slate-200 dark:border-slate-800" : "border-slate-100 opacity-60 dark:border-slate-800")}>
                      <div className="flex items-start gap-3">
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={r.include} onChange={(e) => update(r.key, { include: e.target.checked })} aria-label={`Impor baris ${r.line}`} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{r.description || "(tanpa keterangan)"}</p>
                          <p className="text-xs text-slate-500">{formatDate(r.date)}{r.dup && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Sudah diimpor</span>}</p>
                        </div>
                        <p className={cn("tabular shrink-0 text-sm font-semibold", r.kind === "income" ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>{r.kind === "income" ? "+" : "−"}{formatRupiah(r.amount)}</p>
                      </div>
                      <div className="mt-2 grid grid-cols-[8.75rem_minmax(0,1fr)] gap-2 pl-7">
                        <Select className="h-9 text-xs" aria-label="Jenis" value={r.kind} onChange={(e) => { const kind = e.target.value as Row["kind"]; update(r.key, { kind, categoryId: suggestCategory(r.description, kind, categories) ?? "" }); }}>
                          <option value="expense">Pengeluaran</option><option value="income">Pemasukan</option>
                        </Select>
                        <Select className="h-9 text-xs" aria-label="Kategori" value={r.categoryId} onChange={(e) => update(r.key, { categoryId: e.target.value })}>
                          <option value="">Tanpa kategori</option>
                          {categories.filter((c) => c.kind === r.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </Select>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="sticky bottom-20 z-10 sm:bottom-4">
                <Button className="w-full shadow-lg" onClick={commit} loading={busy} disabled={!chosen.length}>Impor {chosen.length} transaksi</Button>
              </div>
            </>
          )}
        </>
      )}

      <section className="space-y-2">
        <h2 className="flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300"><History className="h-4 w-4" /> Riwayat impor</h2>
        {history === null ? <Skeleton className="h-16" /> : history.length === 0 ? <p className="px-1 text-sm text-slate-500">Belum ada impor.</p> : (
          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{h.file_name}</p>
                    <p className="truncate text-xs text-slate-500">{formatDateTime(h.created_at)} · {h.account_name ?? "rekening dihapus"} · {h.imported_count} masuk{h.skipped_count ? `, ${h.skipped_count} dilewati` : ""}</p>
                  </div>
                  {Number(h.remaining) > 0 && <button onClick={() => setUndo(h)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label={`Batalkan impor ${h.file_name}`}><Trash2 className="h-4 w-4" /></button>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <ConfirmDialog open={!!undo} danger loading={busy} title="Batalkan impor ini?" confirmLabel="Batalkan impor"
        message={`${undo?.remaining ?? 0} transaksi hasil impor "${undo?.file_name}" akan dihapus. Transaksi lain tidak terpengaruh.`} onConfirm={doUndo} onCancel={() => setUndo(null)} />
    </div>
  );
}
