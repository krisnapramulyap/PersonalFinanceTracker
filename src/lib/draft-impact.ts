import type { Draft } from "@/lib/drafts";
import type { AccountBalance } from "@/lib/types";

/** Efek kas per akun: nilai positif menambah, negatif mengurangi. */
export interface ImpactLine { accountId: string; before: number; after: number; delta: number }
export interface DraftImpact {
  nature: "expense" | "income" | "transfer" | "debt";
  /** apakah memengaruhi laporan pemasukan/pengeluaran */
  countsInReports: boolean;
  lines: ImpactLine[];
  /** saldo akun asal menjadi negatif (bukan kartu kredit) */
  overdraft: boolean;
}

const OUT = new Set(["expense", "debt_receivable", "debt_repay"]);

/** Dampak keuangan sebuah draf (murni, deterministik, tanpa menyimpan apa pun). */
export function draftImpact(d: Draft, accounts: AccountBalance[]): DraftImpact | null {
  const amt = Number(d.amount) || 0;
  if (amt <= 0 || !d.accountId) return null;
  const acc = accounts.find((a) => a.id === d.accountId);
  if (!acc) return null;
  const line = (a: AccountBalance, delta: number): ImpactLine => ({ accountId: a.id, before: a.balance, after: Math.round((a.balance + delta) * 100) / 100, delta });
  const lines: ImpactLine[] = [];
  if (d.kind === "transfer") {
    const to = accounts.find((a) => a.id === d.toAccountId);
    lines.push(line(acc, -amt));
    if (to) lines.push(line(to, amt));
  } else {
    lines.push(line(acc, OUT.has(d.kind) ? -amt : amt));
  }
  const nature = d.kind === "expense" ? "expense" : d.kind === "income" ? "income" : d.kind === "transfer" ? "transfer" : "debt";
  const first = lines[0];
  return { nature, countsInReports: nature === "expense" || nature === "income", lines, overdraft: first.after < 0 && acc.type !== "credit" && first.delta < 0 };
}

export interface RecentTx { id: string; kind: string; amount: number; occurred_at: string; account_id?: string | null; description?: string | null; merchant?: string | null }

const norm = (s?: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Transaksi yang mirip draf: nominal sama, akun sama, tanggal berdekatan, jenis searah. */
export function findDuplicates(d: Draft, recent: RecentTx[], windowDays = 1): RecentTx[] {
  const amt = Number(d.amount) || 0;
  if (amt <= 0 || !d.date) return [];
  const t0 = Date.parse(`${d.date}T12:00:00`);
  const dk = d.kind === "transfer" ? ["transfer_out"] : d.kind === "income" ? ["income"] : d.kind === "expense" ? ["expense"]
    : d.kind === "debt_payable" ? ["debt_in"] : d.kind === "debt_receivable" ? ["debt_out"] : d.kind === "debt_repay" ? ["debt_repay"] : ["debt_collect"];
  const text = norm(d.merchant || d.description);
  return recent.filter((r) => {
    if (Math.abs(Number(r.amount) - amt) > 0.005) return false;
    if (!dk.includes(r.kind)) return false;
    if (d.accountId && r.account_id && r.account_id !== d.accountId) return false;
    const dt = Math.abs(Date.parse(r.occurred_at) - t0) / 86400000;
    if (!(dt <= windowDays + 0.5)) return false;
    const rt = norm(r.merchant || r.description);
    return !text || !rt || rt.includes(text) || text.includes(rt);
  });
}
