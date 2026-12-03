"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SPEECH_TAG } from "@/i18n/config";
import type { MsgKey } from "@/i18n/messages";
import { useLocale, useT } from "@/i18n/provider";
import { bestAlternative } from "@/lib/nlp/speech-alt";

interface SRResult { [i: number]: { transcript: string; confidence?: number }; isFinal: boolean; length: number }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SRInstance {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SRInstance;

const getCtor = (): SRCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const ERRORS: Record<string, MsgKey> = {
  "not-allowed": "sp.notAllowed",
  "service-not-allowed": "sp.serviceNotAllowed",
  "no-speech": "sp.noSpeech",
  "audio-capture": "sp.audioCapture",
  network: "sp.network",
};

/** Pengenalan suara sesuai bahasa aplikasi (Web Speech API). Tidak tersedia di semua browser → `supported` false. */
export function useSpeech(onFinalText: (text: string) => void) {
  const t = useT();
  const locale = useLocale();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SRInstance | null>(null);
  const cbRef = useRef(onFinalText);
  cbRef.current = onFinalText;

  useEffect(() => { setSupported(!!getCtor()); return () => recRef.current?.abort(); }, []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    setError(null);
    setInterim("");
    const rec = new Ctor();
    rec.lang = SPEECH_TAG[locale];
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cbRef.current(bestAlternative(Array.from({ length: r.length }, (_, k) => r[k].transcript)));
        else live += r[0].transcript;
      }
      setInterim(live);
    };
    rec.onerror = (e) => { if (e.error !== "aborted") setError(ERRORS[e.error] ? t(ERRORS[e.error]) : t("sp.failed", { e: e.error })); };
    rec.onend = () => { setListening(false); setInterim(""); };
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { setError(t("sp.cantStart")); }
  }, [t, locale]);

  const stop = useCallback(() => recRef.current?.stop(), []);
  return { supported, listening, interim, error, start, stop };
}
