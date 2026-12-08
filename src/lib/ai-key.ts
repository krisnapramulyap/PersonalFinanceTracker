"use client";
/**
 * Kunci Gemini milik pengguna (BYOK, mode sesi).
 * - Disimpan hanya di sessionStorage tab ini (hilang saat tab ditutup), TIDAK di localStorage, TIDAK dikirim ke penyimpanan server.
 * - Dikirim ke server hanya sebagai header per-request ke /api/ai/*, lalu diteruskan ke Google.
 * - Risiko yang diketahui: skrip yang berjalan di halaman (XSS) bisa membaca sessionStorage. Aplikasi memakai CSP/escape React, tetapi
 *   untuk kunci berkuota besar gunakan kunci khusus dengan batas penggunaan di Google AI Studio.
 */
const K = { key: "sft-ai-key", model: "sft-ai-model", off: "sft-ai-off" } as const;
const EVT = "sft-ai-key-changed";

const get = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* mode privat */ } window.dispatchEvent(new Event(EVT)); };

export const getAiKey = () => get(K.key);
export const getAiModel = () => get(K.model);
export const aiDisabledByUser = () => get(K.off) === "1";
/** Ada kunci pengguna dan belum dimatikan. */
export const userAiActive = () => !!getAiKey() && !aiDisabledByUser();

export const saveAiKey = (key: string, model?: string | null) => { set(K.key, key.trim()); if (model) set(K.model, model); };
export const setAiModel = (m: string) => set(K.model, m);
export const setAiDisabled = (off: boolean) => set(K.off, off ? "1" : null);
export const clearAiKey = () => { set(K.key, null); set(K.model, null); set(K.off, null); };

export const maskKey = (k: string) => (k.length <= 8 ? "••••" : `${k.slice(0, 4)}••••••••${k.slice(-4)}`);

/** Header untuk panggilan /api/ai/*; kosong bila tidak ada kunci aktif. */
export function aiHeaders(): Record<string, string> {
  const key = getAiKey();
  if (!key || aiDisabledByUser()) return {};
  const model = getAiModel();
  return model ? { "x-ai-key": key, "x-ai-model": model } : { "x-ai-key": key };
}

import { useEffect, useState } from "react";
/** Reaktif: apakah kunci pengguna aktif di tab ini. */
export function useUserAiActive() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(userAiActive());
    f();
    window.addEventListener(EVT, f);
    return () => window.removeEventListener(EVT, f);
  }, []);
  return on;
}
