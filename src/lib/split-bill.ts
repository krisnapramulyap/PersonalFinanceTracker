/**
 * Bagi tagihan (basis kas): Anda membayar penuh dari satu rekening. Bagian Anda = PENGELUARAN (konsumsi); bagian tiap teman = PIUTANG
 * (hanya menggerakkan kas, bukan pengeluaran). Total kas keluar = total tagihan, tidak dihitung dua kali.
 */
export interface Share { name: string; amount: number }

/** Bagi rata ke `people` orang (termasuk Anda) dalam rupiah bulat; sisa pembagian jatuh ke bagian Anda. */
export function splitEqually(total: number, people: number): { mine: number; each: number } {
  const n = Math.max(1, Math.floor(people));
  const each = Math.floor(total / n);
  return { each, mine: Math.round(total - each * (n - 1)) };
}

export interface SplitCheck { ok: boolean; reason?: "total" | "names" | "amounts" | "dup"; sum: number }

/** Jumlah bagian Anda + semua teman harus sama dengan total; nama wajib & unik; nominal positif. */
export function checkSplit(total: number, mine: number, others: Share[]): SplitCheck {
  const sum = Math.round((mine + others.reduce((s, o) => s + o.amount, 0)) * 100) / 100;
  if (!(total > 0) || mine < 0 || others.length === 0) return { ok: false, reason: "total", sum };
  if (others.some((o) => !o.name.trim())) return { ok: false, reason: "names", sum };
  if (others.some((o) => !(o.amount > 0))) return { ok: false, reason: "amounts", sum };
  const names = others.map((o) => o.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return { ok: false, reason: "dup", sum };
  if (Math.abs(sum - total) > 0.005) return { ok: false, reason: "total", sum };
  return { ok: true, sum };
}
