/** Siklus kartu kredit: tanggal tagihan/jatuh tempo berikutnya, pemakaian limit. Murni (tanpa efek ke saldo). */
export interface CardInput { limit: number | null; balance: number; statementDay: number | null; dueDay: number | null }
export interface CardSummary {
  used: number; available: number | null; utilizationPct: number | null;
  nextStatement: string | null; nextDue: string | null; daysToDue: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;

/** Tanggal berikutnya (>= hari ini) dengan hari-dalam-bulan `day`; bulan pendek memakai hari terakhir bulan itu. today = "YYYY-MM-DD". */
export function nextOccurrence(day: number, today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const dim = (yy: number, mm0: number) => new Date(Date.UTC(yy, mm0 + 1, 0)).getUTCDate();
  const thisMonth = Math.min(day, dim(y, m - 1));
  if (thisMonth >= d) return iso(y, m - 1, thisMonth);
  const ny = m === 12 ? y + 1 : y, nm0 = m === 12 ? 0 : m;
  return iso(ny, nm0, Math.min(day, dim(ny, nm0)));
}

const diffDays = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

export function cardSummary(c: CardInput, today: string): CardSummary {
  const used = Math.max(0, -c.balance);
  const hasLimit = c.limit != null && c.limit > 0;
  const nextDue = c.dueDay ? nextOccurrence(c.dueDay, today) : null;
  return {
    used,
    available: hasLimit ? Math.max(0, (c.limit as number) - used) : null,
    utilizationPct: hasLimit ? Math.round((used / (c.limit as number)) * 1000) / 10 : null,
    nextStatement: c.statementDay ? nextOccurrence(c.statementDay, today) : null,
    nextDue,
    daysToDue: nextDue ? diffDays(today, nextDue) : null,
  };
}
