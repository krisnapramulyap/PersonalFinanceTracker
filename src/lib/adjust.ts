/**
 * Penyesuaian saldo rekening: samakan saldo di aplikasi dengan saldo sebenarnya (mis. di mutasi bank).
 * Selisih dicatat sebagai KOREKSI SALDO AWAL: bukan pemasukan/pengeluaran, sehingga laporan arus kas tidak berubah,
 * sedangkan saldo dan kekayaan bersih menjadi benar. Murni (tanpa efek samping).
 */
const cents = (n: number) => Math.round(n * 100) / 100;

export interface AdjustPlan {
  diff: number;          // saldo sebenarnya - saldo di aplikasi (+ menambah, - mengurangi)
  newInitial: number;    // saldo awal baru yang menghasilkan saldo sebenarnya
  overallocated: number; // kelebihan alokasi Pocket setelah penyesuaian (0 bila aman)
}

export function adjustmentPlan(current: { balance: number; initial_balance: number; pockets_total: number }, actual: number): AdjustPlan {
  const diff = cents(actual - current.balance);
  return {
    diff,
    newInitial: cents(current.initial_balance + diff),
    overallocated: cents(Math.max(0, current.pockets_total - actual)),
  };
}
