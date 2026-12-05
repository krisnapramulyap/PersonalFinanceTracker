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
  onstart: (() => void) | null; onaudiostart: (() => void) | null; onspeechstart: (() => void) | null;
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

const SETTLE_MS = 2500;
const START_TIMEOUT_MS = 6000; // mikrofon "menyala" tetapi audio tak pernah mulai = macet
const SILENCE_TIMEOUT_MS = 12000; // audio mulai tetapi tak ada ucapan terbaca
const isMobile = () => typeof navigator !== "undefined" && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);

/** Pengenalan suara sesuai bahasa aplikasi (Web Speech API). Tidak tersedia di semua browser → `supported` false.
 *  `stuck` true bila mikrofon menyala tetapi tak merekam (umum di browser dalam-aplikasi/iOS): UI menawarkan perekam cadangan. */
export function useSpeech(onFinalText: (text: string) => void) {
  const t = useT();
  const locale = useLocale();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false); // audio benar-benar masuk
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const recRef = useRef<SRInstance | null>(null);
  const wantRef = useRef(false);
  const gotAudio = useRef(false);
  const gotText = useRef(false);
  const restarts = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cbRef = useRef(onFinalText);
  cbRef.current = onFinalText;

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; if (settleTimer.current) { clearTimeout(settleTimer.current); settleTimer.current = null; } };
  const finish = useCallback(() => { clearTimers(); wantRef.current = false; setListening(false); setHearing(false); setInterim(""); }, []);

  useEffect(() => { setSupported(!!getCtor()); return () => { wantRef.current = false; clearTimers(); recRef.current?.abort(); }; }, []);

  const begin = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = SPEECH_TAG[locale];
    rec.continuous = !isMobile(); // HP: satu ucapan per sesi lebih andal; disambung otomatis di onend
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.onaudiostart = () => { gotAudio.current = true; setHearing(true); };
    rec.onspeechstart = () => { gotAudio.current = true; setHearing(true); };
    rec.onresult = (e) => {
      gotText.current = true;
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cbRef.current(bestAlternative(Array.from({ length: r.length }, (_, k) => r[k].transcript)));
        else live += r[0].transcript;
      }
      setInterim(live);
      // ucapan selesai (hening ±2,5 dtk setelah hasil akhir): berhenti sendiri agar langsung diproses
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => stopRef.current(), SETTLE_MS);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      if (e.error === "no-speech" && wantRef.current && restarts.current < 3) return; // onend akan menyambung lagi
      setError(ERRORS[e.error] ? t(ERRORS[e.error]) : t("sp.failed", { e: e.error }));
      if (e.error === "audio-capture" || e.error === "network" || e.error === "service-not-allowed") setStuck(true);
      wantRef.current = false;
    };
    rec.onend = () => {
      // HP menutup sesi sendiri setelah satu ucapan/jeda: sambung lagi selama pengguna belum menekan berhenti
      if (wantRef.current && restarts.current < 25) {
        restarts.current++;
        try { begin(); return; } catch { /* jatuh ke finish */ }
      }
      finish();
    };
    recRef.current = rec;
    rec.start();
  }, [t, locale, finish]);

  const start = useCallback(async () => {
    if (!getCtor()) return;
    setError(null); setStuck(false); setInterim("");
    gotAudio.current = false; gotText.current = false; restarts.current = 0;
    clearTimers();
    if (stopTimer.current) { clearTimeout(stopTimer.current); stopTimer.current = null; } // penjaga stop() lama tak boleh membunuh sesi baru
    // pancing izin mikrofon lebih dulu (tanpa izin, sebagian browser "menyala" tetapi diam)
    try {
      const s = await navigator.mediaDevices?.getUserMedia?.({ audio: true });
      s?.getTracks().forEach((tr) => tr.stop());
    } catch (e) {
      const name = (e as Error).name;
      setError(t(name === "NotAllowedError" ? "sp.notAllowed" : "sp.audioCapture"));
      setStuck(name !== "NotAllowedError");
      return;
    }
    wantRef.current = true;
    setListening(true);
    try { begin(); } catch { finish(); setError(t("sp.cantStart")); setStuck(true); return; }
    timers.current.push(setTimeout(() => {
      if (wantRef.current && !gotAudio.current && !gotText.current) {
        recRef.current?.abort(); finish(); setStuck(true); setError(t("sp.stuck"));
      }
    }, START_TIMEOUT_MS));
    timers.current.push(setTimeout(() => {
      if (wantRef.current && !gotText.current) { recRef.current?.stop(); finish(); setError(t("sp.noSpeech")); setStuck(true); }
    }, SILENCE_TIMEOUT_MS + START_TIMEOUT_MS));
  }, [begin, finish, t]);

  const stop = useCallback(() => {
    const rec = recRef.current;
    const active = wantRef.current;
    wantRef.current = false;
    clearTimers();
    if (!rec || !active) { finish(); return; } // tidak ada sesi berjalan: tak perlu apa pun
    try { rec.stop(); } catch { /* sudah berhenti */ }
    // jangan pernah macet: bila onend tak datang, paksa berhenti (hanya untuk sesi ini)
    if (stopTimer.current) clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(() => {
      stopTimer.current = null;
      if (recRef.current === rec) { try { rec.abort(); } catch { /* */ } finish(); }
    }, 1500);
  }, [finish]);
  stopRef.current = stop;
  return { supported, listening, hearing, interim, error, stuck, start, stop };
}
