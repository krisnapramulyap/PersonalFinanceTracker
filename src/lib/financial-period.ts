/**
 * Periode keuangan (WEB_MASTER_PROMPT §5 Planning). Murni & bebas zona waktu: bekerja pada TANGGAL kalender
 * "YYYY-MM-DD" (hari menurut zona waktu pengguna, ditentukan pemanggil). Satu definisi untuk server, Web, dan iOS.
 *
 * Aturan:
 *  - month   : tanggal 1 s.d. akhir bulan.
 *  - payday  : mulai di tanggal `paydayDay` (1–31); pada bulan yang lebih pendek, dipakai hari terakhir bulan itu
 *              (gajian 31 → 28/29 Feb, 30 Apr). Periode berakhir sehari sebelum awal periode berikutnya.
 *              Contoh gajian 25: 25 Nov – 24 Des.
 *  - week    : Senin – Minggu.
 *  - custom  : mulai `customStart`, panjang `customDays` hari, berulang.
 *  - Semua batas inklusif di `start` & `end`; `nextStart` = hari sesudah `end`.
 *  - Sisa hari memakai hari ini SEBAGAI HARI YANG MASIH BISA DIBELANJAKAN (inklusif): hari terakhir periode → 1.
 */
export type PeriodMode = "month" | "payday" | "week" | "custom";
export interface PeriodConfig { mode: PeriodMode; paydayDay?: number; customStart?: string; customDays?: number }
export interface FinancialPeriod { start: string; end: string; nextStart: string; days: number }

type YMD = [number, number, number];
const parse = (s: string): YMD => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`Tanggal tidak valid: ${s}`);
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) throw new RangeError(`Tanggal tidak valid: ${s}`);
  return [y, mo, d];
};
const pad = (n: number) => String(n).padStart(2, "0");
const fmt = ([y, m, d]: YMD) => `${y}-${pad(m)}-${pad(d)}`;
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const toDay = (s: string) => { const [y, m, d] = parse(s); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); };
const fromDay = (n: number) => { const t = new Date(n * 86400000); return fmt([t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]); };
export const addDays = (s: string, n: number) => fromDay(toDay(s) + n);
export const diffDays = (a: string, b: string) => toDay(b) - toDay(a);

function paydayStart(y: number, m: number, day: number): string {
  return fmt([y, m, Math.min(day, daysInMonth(y, m))]);
}

/** Periode yang memuat `today`. */
export function periodFor(today: string, cfg: PeriodConfig): FinancialPeriod {
  const [y, m] = parse(today);
  let start: string, nextStart: string;
  switch (cfg.mode) {
    case "month":
      start = fmt([y, m, 1]);
      nextStart = m === 12 ? fmt([y + 1, 1, 1]) : fmt([y, m + 1, 1]);
      break;
    case "payday": {
      const day = cfg.paydayDay ?? 1;
      if (!Number.isInteger(day) || day < 1 || day > 31) throw new RangeError("Tanggal gajian harus 1–31.");
      const thisStart = paydayStart(y, m, day);
      const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
      const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
      if (today >= thisStart) { start = thisStart; nextStart = paydayStart(ny, nm, day); }
      else { start = paydayStart(py, pm, day); nextStart = thisStart; }
      break;
    }
    case "week": {
      const dow = (((toDay(today) + 3) % 7) + 7) % 7; // 1970-01-01 = Kamis → Senin = 0
      start = addDays(today, -dow);
      nextStart = addDays(start, 7);
      break;
    }
    case "custom": {
      const len = cfg.customDays ?? 0;
      if (!cfg.customStart || !Number.isInteger(len) || len < 1) throw new RangeError("Periode kustom butuh tanggal mulai dan panjang ≥ 1 hari.");
      const k = Math.floor(diffDays(cfg.customStart, today) / len);
      start = addDays(cfg.customStart, k * len);
      nextStart = addDays(start, len);
      break;
    }
  }
  return { start, end: addDays(nextStart, -1), nextStart, days: diffDays(start, nextStart) };
}

/** Sisa hari yang masih bisa dibelanjakan, termasuk hari ini (hari terakhir = 1). 0 bila `today` di luar periode. */
export function remainingDays(today: string, p: FinancialPeriod): number {
  if (today < p.start || today > p.end) return 0;
  return diffDays(today, p.end) + 1;
}

/**
 * Jatah harian = sisa anggaran yang layak ÷ sisa hari (dibulatkan ke bawah ke sen agar tidak melebihi sisa).
 * Sisa ≤ 0 atau tanpa sisa hari → 0 (tidak pernah negatif). Transfer, perpindahan Pocket, dan pembayaran kartu
 * bukan pengeluaran sehingga tidak ikut di `spent` (tanggung jawab pemanggil: pakai sumber pl_entries).
 */
export function dailyAllowance(budget: number, spent: number, today: string, p: FinancialPeriod): { perDay: number; remaining: number; days: number } {
  const remaining = Math.max(0, Math.round((budget - spent) * 100) / 100);
  const days = remainingDays(today, p);
  if (days === 0 || remaining === 0) return { perDay: 0, remaining, days };
  return { perDay: Math.floor((remaining * 100) / days) / 100, remaining, days };
}

/** Rollover: sisa anggaran periode lalu (hanya yang positif; kelebihan belanja tidak dibawa) ditambahkan bila diaktifkan. */
export function rolloverCarry(prevBudget: number, prevSpent: number, enabled: boolean): number {
  return enabled ? Math.max(0, Math.round((prevBudget - prevSpent) * 100) / 100) : 0;
}

/** Periode anggaran untuk label bulan `YYYY-MM` (hanya mode month/payday): payday → mulai tgl H bulan itu. */
export function periodForLabel(label: string, cfg: PeriodConfig): FinancialPeriod {
  const m = /^(\d{4})-(\d{2})$/.exec(label);
  if (!m) throw new RangeError("Bulan tidak valid");
  const y = Number(m[1]), mo = Number(m[2]);
  if (mo < 1 || mo > 12) throw new RangeError("Bulan tidak valid");
  if (cfg.mode === "payday") return periodFor(paydayStart(y, mo, cfg.paydayDay ?? 1), cfg);
  return periodFor(`${label}-01`, { mode: "month" });
}
export const prevLabel = (label: string) => { const [y, m] = label.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };
