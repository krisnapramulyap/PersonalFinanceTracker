"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const MAX_MS = 30_000;
const pickMime = () => {
  if (typeof MediaRecorder === "undefined") return "";
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
};

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

/** Merekam suara (maks. 30 detik) untuk ditranskripsi server. Dipakai bila Web Speech API tidak tersedia. */
export function useRecorder(onAudio: (audio: { base64: string; mime: string }) => void) {
  const [supported, setSupported] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cb = useRef(onAudio);
  cb.current = onAudio;

  useEffect(() => {
    setSupported(typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined");
    return () => { if (timer.current) clearTimeout(timer.current); recRef.current?.stream.getTracks().forEach((t) => t.stop()); };
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        if (timer.current) clearTimeout(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
        if (blob.size < 800) return;
        cb.current({ base64: await toBase64(blob), mime: blob.type });
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      timer.current = setTimeout(() => rec.state !== "inactive" && rec.stop(), MAX_MS);
    } catch (e) {
      setError((e as Error).name === "NotAllowedError" ? "denied" : "failed");
    }
  }, []);

  const stop = useCallback(() => { if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop(); }, []);
  return { supported, recording, error, start, stop };
}
