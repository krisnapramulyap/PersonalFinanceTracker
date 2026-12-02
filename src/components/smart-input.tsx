"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Keyboard, Mic, MicOff, PenLine, ScanLine, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { ReviewModal } from "@/components/review-modal";
import { useSync } from "@/components/sync-provider";
import { TransactionModal, type TxTab } from "@/components/transaction-modal";
import { Button, Modal, Spinner, Textarea } from "@/components/ui";
import { parsedToDrafts, receiptToDraft, type Draft } from "@/lib/drafts";
import { blobToBase64, compressImage } from "@/lib/image";
import { fromAiItems, fromAiReceipt } from "@/lib/nlp/ai-map";
import { parseTransactions, type ParsedItem } from "@/lib/nlp/parse";
import { parseReceiptText, type ParsedReceipt } from "@/lib/nlp/receipt";
import { cacheGet, cacheSet } from "@/lib/offline";
import { recognizeReceipt } from "@/lib/ocr";
import { useSpeech } from "@/lib/speech";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountBalance, Category } from "@/lib/types";
import { cn } from "@/lib/utils";

export type InputMode = null | "chooser" | "manual" | "voice" | "scan" | "review";

const EXAMPLES = [
  "Tadi beli nasi goreng 20 ribu",
  "Bayar listrik 350 ribu dari Mandiri",
  "Saya menerima gaji 7 juta",
  "Transfer 500 ribu dari BCA ke DANA",
];

/** Memuat rekening & kategori (dengan salinan lokal saat offline). */
function useRefData(active: boolean) {
  const { userId } = useSync();
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (async () => {
      const supabase = getSupabase();
      try {
        const [a, c] = await Promise.all([
          supabase.from("account_balances").select("*").eq("is_active", true).order("sort_order").order("created_at"),
          supabase.from("categories").select("*").order("sort_order").order("name"),
        ]);
        if (a.error || c.error) throw a.error ?? c.error;
        if (cancelled) return;
        setAccounts((a.data ?? []) as AccountBalance[]);
        setCategories((c.data ?? []) as Category[]);
        cacheSet(userId, "accounts", a.data);
        cacheSet(userId, "categories", c.data);
      } catch {
        const [la, lc] = await Promise.all([cacheGet<AccountBalance[]>(userId, "accounts"), cacheGet<Category[]>(userId, "categories")]);
        if (cancelled) return;
        setAccounts(la ?? []);
        setCategories(lc ?? []);
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, [active, userId]);
  return { accounts, categories, ready };
}

export function SmartInput({ mode, manualTab, aiEnabled, onMode }: { mode: InputMode; manualTab: TxTab; aiEnabled: boolean; onMode: (m: InputMode) => void }) {
  const ref = useRefData(mode !== null && mode !== "manual");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [reviewHeading, setReviewHeading] = useState<string | undefined>();
  const close = useCallback(() => { onMode(null); setPhoto(null); }, [onMode]);

  const toReview = (d: Draft[], p: Blob | null, heading?: string) => { setDrafts(d); setPhoto(p); setReviewHeading(heading); onMode("review"); };

  return (
    <>
      <Chooser open={mode === "chooser"} onClose={close} onPick={(m) => onMode(m)} />
      <TransactionModal open={mode === "manual"} initialTab={manualTab} onClose={close} />
      <VoiceModal open={mode === "voice"} onClose={close} ref_={ref} aiEnabled={aiEnabled} onParsed={(d) => toReview(d, null)} />
      <ScanModal open={mode === "scan"} onClose={close} ref_={ref} aiEnabled={aiEnabled} onParsed={(d, p, h) => toReview(d, p, h)} />
      <ReviewModal open={mode === "review"} initial={drafts} accounts={ref.accounts} categories={ref.categories} photo={photo} heading={reviewHeading} onClose={close} />
    </>
  );
}

function Chooser({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (m: InputMode) => void }) {
  const options = [
    { mode: "manual" as const, icon: PenLine, title: "Ketik transaksi", desc: "Isi nominal, kategori, dan rekening", tone: "bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300" },
    { mode: "scan" as const, icon: Camera, title: "Foto struk", desc: "Kamera membaca nominal, toko, dan tanggal", tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300" },
    { mode: "voice" as const, icon: Mic, title: "Suara / kalimat", desc: "“Tadi beli nasi goreng 20 ribu”", tone: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300" },
  ];
  return (
    <Modal open={open} onClose={onClose} title="Catat transaksi">
      <div className="space-y-2.5">
        {options.map((o) => (
          <button key={o.mode} onClick={() => onPick(o.mode)}
            className="flex w-full items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left transition active:scale-[0.99] hover:border-brand-300 dark:border-slate-700">
            <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", o.tone)}><o.icon className="h-6 w-6" /></span>
            <span className="min-w-0"><span className="block text-base font-semibold">{o.title}</span><span className="block text-sm text-slate-500">{o.desc}</span></span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

type RefData = ReturnType<typeof useRefData>;

function VoiceModal({ open, onClose, ref_, aiEnabled, onParsed }: { open: boolean; onClose: () => void; ref_: RefData; aiEnabled: boolean; onParsed: (d: Draft[]) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const speech = useSpeech((t) => setText((cur) => (cur ? `${cur} ${t}` : t)));
  const { stop } = speech;

  useEffect(() => { if (open) setText(""); else stop(); }, [open, stop]);

  async function process() {
    const input = text.trim();
    if (!input) return toast.error("Ucapkan atau ketik transaksi terlebih dahulu.");
    if (speech.listening) stop();
    setBusy(true);
    let items: ParsedItem[] = [];
    const accs = ref_.accounts.map((a) => ({ id: a.id, name: a.name, type: a.type }));
    if (aiEnabled && navigator.onLine) {
      try {
        const res = await fetch("/api/ai/parse", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({
            text: input, accounts: accs.map((a) => a.name), today: new Date().toISOString().slice(0, 10),
            categories: ref_.categories.map((c) => `${c.name} (${c.kind === "income" ? "pemasukan" : "pengeluaran"})`),
          }),
        });
        if (res.ok) items = fromAiItems((await res.json()).items ?? [], accs);
      } catch { /* jatuh ke pemroses lokal */ }
    }
    if (!items.length) items = parseTransactions(input, { accounts: accs });
    setBusy(false);
    if (!items.length) return toast.error("Nominal tidak ditemukan. Sebutkan jumlahnya, mis. “beli kopi 25 ribu”.");
    onParsed(parsedToDrafts(items, ref_.accounts, ref_.categories, "voice"));
  }

  return (
    <Modal open={open} onClose={onClose} title="Suara / kalimat">
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-3">
          {speech.supported ? (
            <button onClick={speech.listening ? speech.stop : speech.start}
              className={cn("flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95",
                speech.listening ? "animate-pulse bg-red-500 shadow-red-500/40" : "bg-brand-600 shadow-brand-600/40")}
              aria-label={speech.listening ? "Berhenti merekam" : "Mulai bicara"}>
              {speech.listening ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
            </button>
          ) : (
            <p className="flex items-start gap-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-800 dark:bg-orange-950/30 dark:text-orange-200">
              <Keyboard className="mt-0.5 h-4 w-4 shrink-0" />
              Browser ini belum mendukung pengenalan suara langsung. Ketik kalimatnya, atau tekan ikon mikrofon pada keyboard HP Anda untuk mendikte.
            </p>
          )}
          <p className="text-sm text-slate-500" aria-live="polite">
            {speech.listening ? (speech.interim || "Mendengarkan… ucapkan transaksi Anda") : speech.supported ? "Ketuk mikrofon lalu bicara" : ""}
          </p>
          {speech.error && <p role="alert" className="text-center text-sm text-red-600 dark:text-red-400">{speech.error}</p>}
        </div>

        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Atau ketik di sini, mis. “Tadi beli nasi goreng 20 ribu dan bensin 50 ribu pakai cash”" rows={3} maxLength={1000} aria-label="Kalimat transaksi" />

        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((e) => (
            <button key={e} onClick={() => setText(e)} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">{e}</button>
          ))}
        </div>

        <Button onClick={process} loading={busy} disabled={!ref_.ready} className="w-full"><Sparkles className="h-4 w-4" /> Proses</Button>
        <p className="text-center text-xs text-slate-500">Anda akan memeriksa hasilnya dulu sebelum disimpan.</p>
      </div>
    </Modal>
  );
}

function ScanModal({ open, onClose, ref_, aiEnabled, onParsed }: { open: boolean; onClose: () => void; ref_: RefData; aiEnabled: boolean; onParsed: (d: Draft[], photo: Blob, heading?: string) => void }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<"idle" | "prepare" | "read">("idle");
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (open) { setStage("idle"); setError(null); setPct(0); } }, [open]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setStage("prepare");
    try {
      const image = await compressImage(file);
      setStage("read");
      let parsed: ParsedReceipt | null = null;
      if (aiEnabled && navigator.onLine) {
        try {
          const res = await fetch("/api/ai/receipt", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ image: await blobToBase64(image), categories: ref_.categories.filter((c) => c.kind === "expense").map((c) => c.name) }),
          });
          if (res.ok) parsed = fromAiReceipt(await res.json());
        } catch { /* lanjut ke OCR di perangkat */ }
      }
      if (!parsed) parsed = parseReceiptText(await recognizeReceipt(image, setPct));
      const draft = receiptToDraft(parsed, ref_.accounts, ref_.categories);
      if (parsed.isTransferProof) draft.description = draft.description || "Transfer (dari bukti transfer)";
      if (!parsed.total) toast.info("Nominal tidak terbaca jelas. Isi manual di langkah berikutnya.");
      onParsed([draft], image, "Periksa hasil scan");
    } catch (e) {
      setError(/fetch|network|load|import/i.test((e as Error).message)
        ? "Gagal memuat mesin pembaca teks. Periksa koneksi internet lalu coba lagi."
        : (e as Error).message || "Foto tidak dapat dibaca. Coba foto yang lebih jelas dan terang.");
    } finally {
      setStage("idle");
      if (camRef.current) camRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const working = stage !== "idle";
  return (
    <Modal open={open} onClose={working ? () => {} : onClose} title="Foto struk">
      <div className="space-y-4">
        {working ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" aria-live="polite">
            <Spinner className="h-8 w-8" />
            <p className="text-sm font-medium">{stage === "prepare" ? "Menyiapkan foto…" : `Membaca struk… ${pct ? `${pct}%` : ""}`}</p>
            <p className="max-w-xs text-xs text-slate-500">Pertama kali bisa agak lama karena mengunduh data bahasa. Setelah itu lebih cepat.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 p-5 text-center dark:bg-slate-800/60">
              <ScanLine className="h-10 w-10 text-brand-600" />
              <p className="text-sm text-slate-600 dark:text-slate-300">Foto struk, nota, bukti transfer, atau tagihan. Posisikan datar, terang, dan seluruh teks terlihat.</p>
            </div>
            <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            <Button className="w-full" onClick={() => camRef.current?.click()} disabled={!ref_.ready}><Camera className="h-5 w-5" /> Ambil foto</Button>
            <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()} disabled={!ref_.ready}><ImagePlus className="h-5 w-5" /> Pilih dari galeri / file</Button>
            {error && <p role="alert" className="text-center text-sm text-red-600 dark:text-red-400">{error}</p>}
            <p className="text-center text-xs text-slate-500">Hasil bacaan selalu bisa Anda perbaiki sebelum disimpan. Foto disimpan sebagai lampiran transaksi.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
