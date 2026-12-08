import { parseGoldPrices, parseIdxPrices, parseRates, type Rate } from "@/lib/market-data";

const BASE = () => (process.env.FX_API_BASE || "https://api.frankfurter.dev").replace(/\/$/, "");

/** Kurs 1 unit `symbol` dalam IDR dari Frankfurter (sumber terbuka, tanpa kunci). Null bila gagal/tidak tersedia. */
export async function fetchIdrRate(symbol: string): Promise<Rate | null> {
  try {
    const res = await fetch(`${BASE()}/v2/rates?base=${encodeURIComponent(symbol)}&quotes=IDR`, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    return parseRates(await res.json()).find((r) => r.quote === "IDR") ?? null;
  } catch { return null; }
}

const todayJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

const IDX_BASE = () => (process.env.IDX_API_BASE || "https://stock.arjum.com").replace(/\/$/, "");

/**
 * Harga terakhir saham BEI dari IDX Edge. Hanya kode saham yang dikirim, dengan kunci milik pemasang aplikasi
 * (`IDX_API_KEY`, tidak pernah sampai ke klien). Kuota 1 per kode. Kosong bila kunci belum dipasang atau sumber gagal.
 */
export async function fetchIdxPrices(codes: string[]): Promise<Map<string, { price: number; date: string }>> {
  const key = process.env.IDX_API_KEY;
  if (!key || !codes.length) return new Map();
  const today = todayJakarta();
  try {
    const res = await fetch(`${IDX_BASE()}/api/price/list?codes=${codes.join(",")}`, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json", "x-api-key": key } });
    return res.ok ? parseIdxPrices(await res.json(), today) : new Map();
  } catch { return new Map(); }
}

const GOLD_BASE = () => (process.env.EMAS_API_BASE || "https://emas.maulanar.my.id").replace(/\/$/, "");

/**
 * Harga buyback emas per merek dari Emas API ID (kunci `EMAS_API_KEY` milik pemasang aplikasi; tidak ada data pengguna
 * yang dikirim). Satu permintaan memuat semua merek dan disimpan 24 jam di cache data Next, karena paket gratis
 * hanya 30 permintaan per bulan. Kosong bila kunci belum dipasang atau sumber gagal.
 */
export async function fetchGoldPrices(): Promise<Map<string, { price: number; date: string }>> {
  const key = process.env.EMAS_API_KEY;
  if (!key) return new Map();
  const ttl = Number(process.env.EMAS_CACHE_SECONDS ?? 86400);
  try {
    const res = await fetch(`${GOLD_BASE()}/api/prices?weight=1&limit=100&sort_by=updated_at&order=desc`, {
      signal: AbortSignal.timeout(8000), headers: { accept: "application/json", "x-api-key": key },
      ...(ttl > 0 ? { next: { revalidate: ttl } } : { cache: "no-store" as const }),
    });
    return res.ok ? parseGoldPrices(await res.json(), todayJakarta()) : new Map();
  } catch { return new Map(); }
}
