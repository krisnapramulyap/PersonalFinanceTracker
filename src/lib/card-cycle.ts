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

// ---- Siklus tagihan (statement) ----
const addDaysIso = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** Tanggal terakhir (<= hari ini) dengan hari-dalam-bulan `day` (bulan pendek memakai hari terakhir). */
export function prevOccurrence(day: number, today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const dim = (yy: number, mm0: number) => new Date(Date.UTC(yy, mm0 + 1, 0)).getUTCDate();
  const thisMonth = Math.min(day, dim(y, m - 1));
  if (thisMonth <= d) return iso(y, m - 1, thisMonth);
  const py = m === 1 ? y - 1 : y, pm0 = m === 1 ? 11 : m - 2;
  return iso(py, pm0, Math.min(day, dim(py, pm0)));
}

export interface StatementCycle {
  start: string;      // hari pertama siklus (inklusif)
  end: string;        // tanggal cetak tagihan = hari terakhir siklus (inklusif)
  nextStart: string;  // hari pertama siklus berikutnya (eksklusif untuk siklus ini)
  due: string | null; // jatuh tempo pertama setelah tanggal cetak
  open: boolean;      // siklus berjalan (belum dicetak)
}

/** Siklus tagihan: satu siklus berjalan + `n` siklus tercetak terakhir, terbaru dulu. Tanpa statementDay → []. */
export function statementCycles(today: string, statementDay: number | null, dueDay: number | null, n = 6): StatementCycle[] {
  if (!statementDay) return [];
  const due = (close: string) => (dueDay ? nextOccurrence(dueDay, addDaysIso(close, 1)) : null);
  const lastClose = prevOccurrence(statementDay, today);
  const out: StatementCycle[] = [];
  const openStart = addDaysIso(lastClose, 1);
  const openEnd = nextOccurrence(statementDay, openStart);
  out.push({ start: openStart, end: openEnd, nextStart: addDaysIso(openEnd, 1), due: due(openEnd), open: true });
  let close = lastClose;
  for (let i = 0; i < n; i++) {
    const prevClose = prevOccurrence(statementDay, addDaysIso(close, -1));
    out.push({ start: addDaysIso(prevClose, 1), end: close, nextStart: addDaysIso(close, 1), due: due(close), open: false });
    close = prevClose;
  }
  return out;
}
