"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

const EVENT = "sft:ai-key-changed";
export const emitAiKeyChanged = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT)); };

/** Apakah pengguna sudah menyimpan kunci Gemini miliknya (AI hanya aktif bila ya). */
export function useAiStatus() {
  const [status, setStatus] = useState<{ configured: boolean; hint: string | null } | null>(null);
  const load = useCallback(() => { api<{ configured: boolean; hint: string | null }>("/api/ai/key").then(setStatus).catch(() => setStatus((s) => s ?? { configured: false, hint: null })); }, []);
  useEffect(() => { load(); window.addEventListener(EVENT, load); return () => window.removeEventListener(EVENT, load); }, [load]);
  return { status, configured: !!status?.configured, reload: load };
}
