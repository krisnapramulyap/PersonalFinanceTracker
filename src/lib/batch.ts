/** Menjalankan pekerjaan satu per satu dengan batas jumlah dan waktu; yang gagal tidak menghentikan yang lain. */
export interface BatchResult { ran: number; failed: number; skipped: number }

export async function runBatch<T>(
  items: T[],
  work: (item: T) => Promise<boolean>,
  opts: { max: number; budgetMs: number; now?: () => number },
): Promise<BatchResult> {
  const now = opts.now ?? Date.now;
  const start = now();
  const queue = items.slice(0, opts.max);
  let ran = 0, failed = 0;
  for (const item of queue) {
    if (now() - start >= opts.budgetMs) break;
    ran++;
    try { if (!(await work(item))) failed++; } catch { failed++; }
  }
  return { ran, failed, skipped: items.length - ran };
}
