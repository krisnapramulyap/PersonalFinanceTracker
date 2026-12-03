"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface SRResult { 0: { transcript: string }; isFinal: boolean; length: number }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SRInstance {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: SREvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SRInstance;

const getCtor = (): SRCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const ERRORS: Record<string, string> = {
  "not-allowed": "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk situs ini di pengaturan browser, atau ketik kalimatnya.",
  "service-not-allowed": "Pengenalan suara tidak diizinkan di browser ini. Ketik kalimatnya.",
  "no-speech": "Suara tidak terdengar. Coba lagi dan bicara lebih dekat ke mikrofon.",
  "audio-capture": "Mikrofon tidak ditemukan.",
  network: "Pengenalan suara membutuhkan koneksi internet. Ketik kalimatnya atau coba lagi saat online.",
};

/** Pengenalan suara bahasa Indonesia (Web Speech API). Tidak tersedia di semua browser → `supported` false. */
export function useSpeech(onFinalText: (text: string) => void) {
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
    rec.lang = "id-ID";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cbRef.current(r[0].transcript.trim());
        else live += r[0].transcript;
      }
      setInterim(live);
    };
    rec.onerror = (e) => { if (e.error !== "aborted") setError(ERRORS[e.error] ?? `Pengenalan suara gagal (${e.error}).`); };
    rec.onend = () => { setListening(false); setInterim(""); };
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { setError("Tidak dapat memulai mikrofon."); }
  }, []);

  const stop = useCallback(() => recRef.current?.stop(), []);
  return { supported, listening, interim, error, start, stop };
}
