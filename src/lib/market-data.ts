/** Parser & aturan murni untuk data pasar (Frankfurter v2: larik {date, base, quote, rate}). */
export interface Rate { date: string; base: string; quote: string; rate: number }

export const TROY_OUNCE_GRAMS = 31.1034768;

export function parseRates(json: unknown): Rate[] {
  if (!Array.isArray(json)) return [];
  const out: Rate[] = [];
  for (const r of json) {
    if (!r || typeof r !== "object") continue;
    const { date, base, quote, rate } = r as Record<string, unknown>;
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && typeof base === "string" && typeof quote === "string"
      && typeof rate === "number" && Number.isFinite(rate) && rate > 0) out.push({ date, base, quote, rate });
  }
  return out;
}

/** Harga per unit aset (IDR) = kurs ÷ pembagi, dibulatkan 4 desimal seperti kolom price. */
export function unitPrice(rate: number, divisor: number): number {
  return Math.round((rate / (divisor > 0 ? divisor : 1)) * 1e4) / 1e4;
}

/** Harga dianggap basi bila lebih dari `maxDays` hari kalender dari hari ini. */
export function isStale(asOf: string | null, today: string, maxDays = 4): boolean {
  if (!asOf) return true;
  const d = (Date.parse(today + "T00:00:00Z") - Date.parse(asOf + "T00:00:00Z")) / 86400000;
  return d > maxDays;
}

/**
 * Saham BEI ditandai `IDX` + kode 4 huruf (mis. IDXBBCA). Awalan ini wajib agar tidak tertukar dengan kode
 * Frankfurter (mis. LINK adalah Link Net di BEI sekaligus Chainlink) atau ticker bursa luar negeri.
 */
export function idxCode(symbol: string): string | null {
  return /^IDX([A-Z]{4})$/.exec(symbol)?.[1] ?? null;
}

/** Jawaban `/api/price/list`: {stocks: {BBCA: {last_price, source_date?}}}. Tanpa `source_date` berarti harga hari ini. */
export function parseIdxPrices(json: unknown, today: string): Map<string, { price: number; date: string }> {
  const out = new Map<string, { price: number; date: string }>();
  const stocks = (json as { stocks?: unknown } | null)?.stocks;
  if (!stocks || typeof stocks !== "object") return out;
  for (const [code, v] of Object.entries(stocks)) {
    const { last_price: price, source_date: date } = (v ?? {}) as Record<string, unknown>;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) continue;
    out.set(code, { price, date: typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today ? date : today });
  }
  return out;
}

/**
 * Emas per merek ditandai `GLD…`; unit dalam gram dan dinilai dengan harga buyback pecahan 1 gram (pembagi 1).
 * Nilai tiap kode = merek dan sumber di Emas API ID, dibandingkan tanpa spasi/huruf besar; sumber pertama diutamakan.
 */
export const GOLD_BRANDS: Record<string, { brand: string; resources: string[] }> = {
  GLDANTAM: { brand: "antam", resources: ["antam"] },
  GLDGALERI: { brand: "galeri24", resources: ["galeri24"] },
  GLDUBS: { brand: "ubs", resources: ["galeri24", "pegadaian"] },
  GLDEMASKU: { brand: "emasku", resources: ["hartadinata"] },
  GLDWARIS: { brand: "warissampoerna", resources: ["warissampoerna"] },
  GLDKHALIM: { brand: "kinghalim", resources: ["kinghalim"] },
  GLDLOTUS: { brand: "lotusarchi", resources: ["lotusarchi"] },
  GLDSEMAR: { brand: "semar", resources: ["semar"] },
};

/** Jawaban `/api/prices`: {data: [{brand, resource, weight, sell_price, buyback_price, updated_at}]} → harga buyback 1 gram terbaru per kode. */
export function parseGoldPrices(json: unknown, today: string): Map<string, { price: number; date: string }> {
  const data = (json as { data?: unknown } | null)?.data;
  const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const best = new Map<string, { price: number; date: string; at: string; rank: number }>();
  for (const row of Array.isArray(data) ? data : []) {
    const { brand, resource, weight, buyback_price: price, updated_at: updated } = (row ?? {}) as Record<string, unknown>;
    if (Number(weight) !== 1 || typeof price !== "number" || !Number.isFinite(price) || price <= 0) continue;
    for (const [code, want] of Object.entries(GOLD_BRANDS)) {
      const rank = want.resources.indexOf(norm(resource));
      if (norm(brand) !== want.brand || rank < 0) continue;
      const at = typeof updated === "string" ? updated : "";
      const day = /^\d{4}-\d{2}-\d{2}/.exec(at)?.[0];
      const old = best.get(code);
      if (old && (old.rank < rank || (old.rank === rank && old.at >= at))) continue;
      best.set(code, { price, date: day && day <= today ? day : today, at, rank });
    }
  }
  return new Map([...best].map(([code, { price, date }]) => [code, { price, date }]));
}
