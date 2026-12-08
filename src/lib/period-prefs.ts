"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import { useDataChanged } from "./events";
import type { PeriodConfig } from "./financial-period";

interface Raw { period_mode: "month" | "payday"; payday_day: number | null }
let cache: Promise<PeriodConfig> | null = null;

const toCfg = (r: Raw): PeriodConfig => (r.period_mode === "payday" && r.payday_day ? { mode: "payday", paydayDay: r.payday_day } : { mode: "month" });
/** Preferensi periode (satu permintaan per sesi halaman; gagal → bulan kalender). */
export function loadPeriodCfg(): Promise<PeriodConfig> {
  cache ??= api<Raw>("/api/budgets/period").then(toCfg).catch(() => { cache = null; return { mode: "month" } as PeriodConfig; });
  return cache;
}
export function resetPeriodCfg() { cache = null; }

/** `cfg` null selama memuat; tampilan menunggu agar tidak memuat dua kali dengan periode berbeda. */
export function usePeriodCfg(): PeriodConfig | null {
  const [cfg, setCfg] = useState<PeriodConfig | null>(null);
  useEffect(() => { let on = true; loadPeriodCfg().then((c) => on && setCfg(c)); return () => { on = false; }; }, []);
  useDataChanged(() => { resetPeriodCfg(); loadPeriodCfg().then(setCfg); });
  return cfg;
}
