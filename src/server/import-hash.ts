import "server-only";
import { createHash } from "node:crypto";

export interface ImportRow { date: string; kind: "income" | "expense"; amount: number; description: string }

/**
 * Sidik per baris mutasi untuk mencegah data ganda saat berkas yang sama (atau yang tumpang-tindih) diimpor ulang.
 * `n` = urutan kemunculan baris identik dalam satu berkas, sehingga dua transaksi yang memang kembar
 * (mis. dua kali beli kopi Rp20.000 di hari yang sama) tetap tersimpan keduanya.
 */
export function hashRows(accountId: string, rows: ImportRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = `${accountId}|${r.date}|${r.kind}|${r.amount.toFixed(2)}|${r.description.toLowerCase().replace(/\s+/g, " ").trim()}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return createHash("sha256").update(`${base}|${n}`).digest("hex");
  });
}
