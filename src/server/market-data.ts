import { parseRates, type Rate } from "@/lib/market-data";

const BASE = () => (process.env.FX_API_BASE || "https://api.frankfurter.dev").replace(/\/$/, "");

/** Kurs 1 unit `symbol` dalam IDR dari Frankfurter (sumber terbuka, tanpa kunci). Null bila gagal/tidak tersedia. */
export async function fetchIdrRate(symbol: string): Promise<Rate | null> {
  try {
    const res = await fetch(`${BASE()}/v2/rates?base=${encodeURIComponent(symbol)}&quotes=IDR`, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    return parseRates(await res.json()).find((r) => r.quote === "IDR") ?? null;
  } catch { return null; }
}
