import { buildSource, type PriceSource } from "@/lib/price-source";

/** Jenis investasi untuk alur "Investasi apa?" (sama dengan aplikasi iPhone). */
export type InvestmentKind = "gold" | "mutual_fund" | "stock" | "deposit" | "bond" | "crypto" | "other";
export const KINDS: InvestmentKind[] = ["gold", "mutual_fund", "stock", "deposit", "bond", "crypto", "other"];
/** Jenis yang punya unit (gram, lembar, koin): beli pertama dicatat sebagai transaksi beli. */
export const hasUnits = (k: InvestmentKind) => k === "gold" || k === "stock" || k === "crypto";

export const LOT_SIZE = 100;
/** Angka ketikan pengguna: "6,5" dan "6.5" = 6,5; "1.250" (kelompok ribuan) = 1250; "1.250,75" = 1250,75. null bila bukan angka. */
export function parseDecimal(input: string): number | null {
  let s = input.trim().replace(/\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Bunga bersih selama `months` bulan (perkiraan untuk ditampilkan; tidak dicatat sebagai pemasukan). */
export function netInterest(principal: number, annualPercent: number, months: number, taxPercent: number): number {
  return round2(((principal * annualPercent) / 100) * (months / 12) * ((100 - taxPercent) / 100));
}

/** Tanggal ISO (yyyy-mm-dd) `months` bulan setelah `start`. */
export function maturityDate(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, last));
  return dt.toISOString().slice(0, 10);
}

export interface AddInput {
  kind: InvestmentKind;
  name: string;
  amount: number;            // modal / pokok / nominal
  quantity: number | null;   // gram / jumlah / lot-atau-lembar
  currentValue: number | null;
  since: string;             // yyyy-mm-dd
  gold: PriceSource;         // sumber harga emas (dunia atau merek)
  coin: string;              // kode koin
  idx: boolean;              // saham BEI?
  inLots: boolean;
  months: number;
  rate: number | null;       // bunga/kupon % setahun
  tax: number | null;
  rollsOver: boolean;
  maturity: string;          // SBN
  couponDay: number;
}

export interface Draft {
  name: string; asset_type: string; symbol: string | null; units: number | null; cost_basis: number; market_value: number; note: string | null;
  external_symbol: string | null; price_divisor: number;
}

const fmt = (iso: string) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };

export function unitsOf(i: AddInput): number | null {
  if (!hasUnits(i.kind) || !i.quantity || i.quantity <= 0) return null;
  return i.kind === "stock" && i.idx && i.inLots ? i.quantity * LOT_SIZE : i.quantity;
}

/** Draf investasi, atau null selama isian belum cukup. Nama emas/kripto/saham diisi otomatis seperti di iPhone. */
export function buildDraft(i: AddInput, coinName?: string): Draft | null {
  const name = i.name.trim();
  if (!(i.amount > 0)) return null;
  const units = unitsOf(i);
  if (hasUnits(i.kind) && units === null) return null;
  const base = { symbol: null, units: null, market_value: i.amount, note: null, external_symbol: null, price_divisor: 1 } as const;
  switch (i.kind) {
    case "gold": {
      const src = buildSource(i.gold);
      return { ...base, name: name || "Emas", asset_type: "gold", units, cost_basis: i.amount, external_symbol: src.external_symbol, price_divisor: src.price_divisor };
    }
    case "crypto": {
      const src = buildSource({ kind: "crypto", arg: i.coin });
      if (!src.external_symbol) return null;
      return { ...base, name: coinName || i.coin, asset_type: "crypto", symbol: i.coin, units, cost_basis: i.amount, external_symbol: src.external_symbol };
    }
    case "stock": {
      if (!name) return null;
      const code = name.toUpperCase();
      const src = i.idx ? buildSource({ kind: "idx", arg: code }) : { external_symbol: null, price_divisor: 1 };
      if (i.idx && !src.external_symbol) return null; // kode BEI wajib 4 huruf
      return { ...base, name: code, asset_type: "stock", symbol: code.slice(0, 20), units, cost_basis: i.amount, external_symbol: src.external_symbol };
    }
    case "mutual_fund":
    case "other":
      if (!name) return null;
      return { ...base, name, asset_type: i.kind, cost_basis: i.amount, market_value: i.currentValue && i.currentValue > 0 ? i.currentValue : i.amount };
    case "deposit": {
      if (!name) return null;
      const parts = [`Mulai ${fmt(i.since)}`, `tenor ${i.months} bulan`, `jatuh tempo ${fmt(maturityDate(i.since, i.months))}`];
      if (i.rate && i.rate > 0) parts.push(`bunga ${i.rate}% (pajak ${i.tax ?? 20}%)`);
      if (i.rollsOver) parts.push("perpanjang otomatis");
      return { ...base, name, asset_type: "deposit", cost_basis: i.amount, note: parts.join(" · ") };
    }
    case "bond": {
      if (!name || !i.rate || i.rate <= 0) return null;
      const note = [`Setelmen ${fmt(i.since)}`, `jatuh tempo ${fmt(i.maturity)}`, `kupon ${i.rate}% (pajak ${i.tax ?? 10}%)`, `kupon tiap tanggal ${i.couponDay}`].join(" · ");
      return { ...base, name: name.toUpperCase(), asset_type: "bond", symbol: name.toUpperCase().slice(0, 20), cost_basis: i.amount, note };
    }
  }
}
