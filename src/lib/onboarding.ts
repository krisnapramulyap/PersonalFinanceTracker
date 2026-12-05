"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export interface OnboardingState {
  tour: "new" | "seen";
  hidden: boolean;
  steps: { accounts: boolean; transactions: boolean; budgets: boolean; reminders: boolean };
}

const EVENT = "sft:onboarding-changed";
export const emitOnboardingChanged = () => window.dispatchEvent(new Event(EVENT));

/** Status tur dan langkah awal; ikut diperbarui saat data berubah atau tur diulang. */
export function useOnboarding() {
  const [state, setState] = useState<OnboardingState | null>(null);
  const reload = useCallback(() => { api<OnboardingState>("/api/onboarding").then(setState).catch(() => {}); }, []);
  useEffect(() => {
    reload();
    window.addEventListener(EVENT, reload);
    window.addEventListener("sft:data-changed", reload);
    return () => { window.removeEventListener(EVENT, reload); window.removeEventListener("sft:data-changed", reload); };
  }, [reload]);
  const patch = useCallback(async (p: { tour?: "new" | "seen"; hidden?: boolean }) => {
    setState(await api<OnboardingState>("/api/onboarding", { method: "PATCH", body: p }));
    emitOnboardingChanged();
  }, []);
  return { state, patch };
}
