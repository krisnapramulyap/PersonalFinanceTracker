import { GOLD_BRANDS, TROY_OUNCE_GRAMS, idxCode } from "@/lib/market-data";

/** Sumber harga otomatis yang dipilih pengguna → kolom `external_symbol` + `price_divisor` (sama dengan aplikasi iPhone). */
export type PriceSourceKind = "manual" | "gold_world" | "gold_brand" | "crypto" | "idx" | "custom";

/** Koin yang terbukti tersedia di Frankfurter (BNB, DOGE, TRX tidak ada). */
export const CRYPTO_COINS = ["BTC", "ETH", "SOL", "XRP", "ADA", "USDT", "USDC", "LTC", "BCH", "LINK", "AVAX", "XLM"] as const;

export const GOLD_BRAND_LABELS: Record<string, string> = {
  GLDANTAM: "Antam", GLDGALERI: "Galeri24", GLDUBS: "UBS", GLDEMASKU: "Emasku",
  GLDWARIS: "Waris Sampoerna", GLDKHALIM: "King Halim", GLDLOTUS: "Lotus Archi", GLDSEMAR: "Semar",
};

export interface PriceSource { kind: PriceSourceKind; arg: string }

/** Jenis sumber bawaan menurut jenis aset. */
export function defaultSourceKind(assetType: string): PriceSourceKind {
  return assetType === "gold" ? "gold_world" : assetType === "crypto" ? "crypto" : assetType === "stock" ? "idx" : "manual";
}

export function buildSource(s: PriceSource): { external_symbol: string | null; price_divisor: number } {
  const arg = s.arg.trim().toUpperCase();
  switch (s.kind) {
    case "gold_world": return { external_symbol: "XAU", price_divisor: TROY_OUNCE_GRAMS };
    case "gold_brand": return arg in GOLD_BRANDS ? { external_symbol: arg, price_divisor: 1 } : { external_symbol: null, price_divisor: 1 };
    case "crypto": return (CRYPTO_COINS as readonly string[]).includes(arg) ? { external_symbol: arg, price_divisor: 1 } : { external_symbol: null, price_divisor: 1 };
    case "idx": return /^[A-Z]{4}$/.test(arg) ? { external_symbol: `IDX${arg}`, price_divisor: 1 } : { external_symbol: null, price_divisor: 1 };
    case "custom": return { external_symbol: arg || null, price_divisor: 1 };
    default: return { external_symbol: null, price_divisor: 1 };
  }
}

export function detectSource(externalSymbol: string | null | undefined, divisor = 1): PriceSource & { divisor: number } {
  const sym = (externalSymbol ?? "").trim().toUpperCase();
  if (!sym) return { kind: "manual", arg: "", divisor };
  if (sym === "XAU" && Math.abs(divisor - TROY_OUNCE_GRAMS) < 1e-6) return { kind: "gold_world", arg: "", divisor };
  if (sym in GOLD_BRANDS) return { kind: "gold_brand", arg: sym, divisor };
  const idx = idxCode(sym);
  if (idx) return { kind: "idx", arg: idx, divisor };
  if ((CRYPTO_COINS as readonly string[]).includes(sym) && divisor === 1) return { kind: "crypto", arg: sym, divisor };
  return { kind: "custom", arg: sym, divisor };
}

export const CRYPTO_NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", XRP: "XRP", ADA: "Cardano", USDT: "Tether", USDC: "USD Coin",
  LTC: "Litecoin", BCH: "Bitcoin Cash", LINK: "Chainlink", AVAX: "Avalanche", XLM: "Stellar",
};
