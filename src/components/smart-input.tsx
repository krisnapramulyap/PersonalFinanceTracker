"use client";
import { aiHeaders, useUserAiActive } from "@/lib/ai-key";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Keyboard, Mic, MicOff, PenLine, ScanLine, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { ReviewModal } from "@/components/review-modal";
import { useSync } from "@/components/sync-provider";
import { TransactionModal, type TxTab } from "@/components/transaction-modal";
import { Button, Modal, Spinner, Textarea } from "@/components/ui";
import { parsedToDrafts, receiptToDraft, type Draft } from "@/lib/drafts";
import { useLocale, useT } from "@/i18n/provider";
import { blobToBase64, compressImage } from "@/lib/image";
import { fromAiItems, fromAiReceipt } from "@/lib/nlp/ai-map";
import { parseTransactions, type ParsedItem } from "@/lib/nlp/parse";
import type { ParsedReceipt } from "@/lib/nlp/receipt";
import { loadRefData } from "@/lib/ref-data";
import { readReceipt } from "@/lib/ocr";
import { useSpeech } from "@/lib/speech";
import { useRecorder } from "@/lib/recorder";
import { findAmounts } from "@/lib/nlp/amount";
import type { AccountBalance, Category } from "@/lib/types";
import { cn } from "@/lib/utils";

export type InputMode = null | "chooser" | "manual" | "voice" | "scan" | "review";


/** Memuat rekening & kategori (dengan salinan lokal saat offline). */
function useRefData(active: boolean) {
  const { userId } = useSync();
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    loadRefData(userId)
      .then((d) => { if (!cancelled) { setAccounts(d.accounts); setCategories(d.categories); setReady(true); } })
      .catch(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [active, userId]);
  return { accounts, categories, ready };
}

export function SmartInput({ mode, manualTab, aiEnabled: serverAi, onMode }: { mode: InputMode; manualTab: TxTab; aiEnabled: boolean; onMode: (m: InputMode) => void }) {
  const userAi = useUserAiActive();
  const aiEnabled = serverAi || userAi; // kunci server atau kunci milik pengguna (BYOK sesi)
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
  const t = useT();
  const options = [
    { mode: "voice" as const, icon: Mic, title: t("si.voice"), desc: t("si.voiceDesc"), tone: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300" },
    { mode: "manual" as const, icon: PenLine, title: t("si.type"), desc: t("si.typeDesc"), tone: "bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300" },
    { mode: "scan" as const, icon: Camera, title: t("si.scan"), desc: t("si.scanDesc"), tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300" },
  ];
  return (
    <Modal open={open} onClose={onClose} title={t("si.chooser")}>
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
  const t = useT();
  const locale = useLocale();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const textRef = useRef("");
  textRef.current = text;
  const speech = useSpeech((s) => setText((cur) => (cur ? `${cur} ${s}` : s)));
  const { stop } = speech;

  // cadangan: rekam lalu transkripsi AI (Firefox, browser dalam-aplikasi, atau Web Speech gagal)
  const recorder = useRecorder(async ({ base64, mime }) => {
    setTranscribing(true);
    try {
      const res = await fetch("/api/ai/transcribe", { method: "POST", headers: { "content-type": "application/json", ...aiHeaders() }, body: JSON.stringify({ audio: base64, mime, lang: locale }) });
      const out = res.ok ? ((await res.json()) as { text?: string }) : null;
      if (!out) toast.error(t("si.rec.failed"));
      else if (!out.text) toast.info(t("si.rec.empty"));
      else { setText((cur) => (cur ? `${cur} ${out.text}` : out.text!)); void process(out.text); }
    } catch { toast.error(t("si.rec.failed")); }
    setTranscribing(false);
  });
  const showRecorder = aiEnabled && recorder.supported; // selalu tersedia bila AI aktif; disorot saat mikrofon langsung macet

  useEffect(() => { if (open) setText(""); else { stop(); recorder.stop(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, stop]);

  // begitu mikrofon berhenti dan ada nominal terbaca, langsung ke layar periksa (tetap bisa diedit di sana)
  const wasListening = useRef(false);
  useEffect(() => {
    if (wasListening.current && !speech.listening && !speech.error) {
      const cur = textRef.current.trim();
      if (cur && findAmounts(cur).length > 0) void process(cur);
    }
    wasListening.current = speech.listening;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.listening]);

  async function process(override?: string) {
    const input = (override ?? text).trim();
    if (!input) return toast.error(t("si.speakFirst"));
    if (speech.listening) stop();
    setBusy(true);
    const accs = ref_.accounts.map((a) => ({ id: a.id, name: a.name, type: a.type }));
    // analis lokal lebih dulu (paham baris, rekening, utang, dan meminta konfirmasi bila ambigu); Gemini hanya cadangan bila lokal tidak menemukan apa pun
    let items: ParsedItem[] = parseTransactions(input, { accounts: accs, locale, categories: ref_.categories.map((c) => ({ name: c.name, kind: c.kind === "income" ? "income" : "expense" })) });
    if (!items.length && aiEnabled && navigator.onLine) {
      try {
        const res = await fetch("/api/ai/parse", {
          method: "POST", headers: { "content-type": "application/json", ...aiHeaders() },
          body: JSON.stringify({
            text: input, accounts: accs.map((a) => a.name), today: new Date().toISOString().slice(0, 10),
            categories: ref_.categories.map((c) => `${c.name} (${c.kind === "income" ? t("si.catIncome") : t("si.catExpense")})`),
          }),
        });
        if (res.ok) items = fromAiItems((await res.json()).items ?? [], accs);
      } catch { /* tidak ada cadangan lagi */ }
    }
    setBusy(false);
    if (!items.length) return toast.error(t("si.noAmount"));
    onParsed(parsedToDrafts(items, ref_.accounts, ref_.categories, "voice"));
  }

  return (
    <Modal open={open} onClose={onClose} title={t("si.voice")}>
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-3">
          {speech.supported ? (
            <button onClick={speech.listening ? speech.stop : speech.start}
              className={cn("flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95",
                speech.listening ? "animate-pulse bg-red-500 shadow-red-500/40" : "bg-brand-600 shadow-brand-600/40")}
              aria-label={speech.listening ? t("si.stopRec") : t("si.startRec")}>
              {speech.listening ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
            </button>
          ) : (
            <p className="flex items-start gap-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-800 dark:bg-orange-950/30 dark:text-orange-200">
              <Keyboard className="mt-0.5 h-4 w-4 shrink-0" />
              {t("si.noSpeech")}
            </p>
          )}
          <p className="text-sm text-slate-500" aria-live="polite">
            {speech.listening ? (speech.interim || (speech.hearing ? t("si.listening") : t("si.starting"))) : speech.supported ? t("si.tapMic") : ""}
          </p>
          {speech.error && <p role="alert" className="text-center text-sm text-red-600 dark:text-red-400">{speech.error}</p>}
        </div>

        {showRecorder && (
          <div className={cn("flex flex-col items-center gap-2 rounded-xl p-3 text-center", speech.stuck ? "bg-brand-50 ring-2 ring-brand-500 dark:bg-brand-950/30" : "bg-slate-50 dark:bg-slate-800/60")}>
            <p className="text-xs text-slate-500">{t("si.rec.hint")}</p>
            {transcribing ? (
              <p className="flex items-center gap-2 text-sm"><Spinner className="h-4 w-4" /> {t("si.rec.transcribing")}</p>
            ) : (
              <Button variant={recorder.recording ? "danger" : "secondary"} onClick={recorder.recording ? recorder.stop : recorder.start} data-testid="rec-button">
                {recorder.recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {recorder.recording ? t("si.rec.stop") : t("si.rec.start")}
              </Button>
            )}
            {recorder.recording && <p className="text-xs text-red-600" aria-live="polite">{t("si.rec.recording")}</p>}
            {recorder.error && <p role="alert" className="text-xs text-red-600">{recorder.error === "denied" ? t("si.rec.denied") : t("si.rec.failed")}</p>}
          </div>
        )}

        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t("si.textPh")} rows={5} maxLength={1000} aria-label={t("si.textAria")} />
        <p className="text-xs text-slate-500" data-testid="multi-tip">{t("si.multiTip")}</p>


        <Button onClick={() => process()} loading={busy} disabled={!ref_.ready} className="w-full"><Sparkles className="h-4 w-4" /> {t("si.process")}</Button>
        <p className="text-center text-xs text-slate-500">{t("si.reviewFirst")}</p>
      </div>
    </Modal>
  );
}

function ScanModal({ open, onClose, ref_, aiEnabled, onParsed }: { open: boolean; onClose: () => void; ref_: RefData; aiEnabled: boolean; onParsed: (d: Draft[], photo: Blob, heading?: string) => void }) {
  const t = useT();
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
            method: "POST", headers: { "content-type": "application/json", ...aiHeaders() },
            body: JSON.stringify({ image: await blobToBase64(image), categories: ref_.categories.filter((c) => c.kind === "expense").map((c) => c.name) }),
          });
          if (res.ok) parsed = fromAiReceipt(await res.json());
        } catch { /* lanjut ke OCR di perangkat */ }
      }
      let blurry = false;
      if (!parsed) {
        const read = await readReceipt(file, setPct); // OCR membaca foto asli (resolusi penuh), bukan versi kompres
        parsed = read.parsed;
        blurry = read.unsure || read.confidence < 65 || parsed.totalCheck === "guess";
      }
      const draft = receiptToDraft(parsed, ref_.accounts, ref_.categories);
      if (parsed.isTransferProof) draft.description = draft.description || t("si.transferProof");
      if (!parsed.total) toast.info(t("si.amountUnclear"));
      else if (blurry) toast.warning(t("si.blurry"));
      onParsed([draft], image, t("si.reviewScan"));
    } catch (e) {
      setError(/fetch|network|load|import/i.test((e as Error).message)
        ? t("si.ocrLoadFail")
        : (e as Error).message || t("si.photoFail"));
    } finally {
      setStage("idle");
      if (camRef.current) camRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const working = stage !== "idle";
  return (
    <Modal open={open} onClose={working ? () => {} : onClose} title={t("si.scan")}>
      <div className="space-y-4">
        {working ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" aria-live="polite">
            <Spinner className="h-8 w-8" />
            <p className="text-sm font-medium">{stage === "prepare" ? t("si.preparing") : t("si.reading", { pct: pct ? `${pct}%` : "" })}</p>
            <p className="max-w-xs text-xs text-slate-500">{t("si.firstTime")}</p>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 p-5 text-center dark:bg-slate-800/60">
              <ScanLine className="h-10 w-10 text-brand-600" />
              <p className="text-sm text-slate-600 dark:text-slate-300">{t("si.scanHelp")}</p>
            </div>
            <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            <Button className="w-full" onClick={() => camRef.current?.click()} disabled={!ref_.ready}><Camera className="h-5 w-5" /> {t("si.takePhoto")}</Button>
            <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()} disabled={!ref_.ready}><ImagePlus className="h-5 w-5" /> {t("si.pickFile")}</Button>
            {error && <p role="alert" className="text-center text-sm text-red-600 dark:text-red-400">{error}</p>}
            <p className="text-center text-xs text-slate-500">{t("si.scanNote")}</p>
          </>
        )}
      </div>
    </Modal>
  );
}
