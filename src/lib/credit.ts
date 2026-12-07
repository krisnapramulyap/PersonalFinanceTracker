/**
 * Ringkasan pendanaan kartu kredit (murni, tanpa efek samping).
 * Saldo kartu negatif = tagihan berjalan. Penyisihan (reservasi) BUKAN pembayaran dan tidak mengubah
 * saldo/utang kartu; hanya penanda dana di rekening sumber.
 */
export interface CcFunding {
  outstanding: number;   // tagihan berjalan (>= 0)
  reserved: number;      // total dana yang disisihkan (status held)
  unreserved: number;    // tagihan yang belum punya dana sisihan
  excess: number;        // sisihan melebihi tagihan
  coveragePct: number;   // 0..100 (100 bila tidak ada tagihan)
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function ccFunding(balance: number, reserved: number): CcFunding {
  const outstanding = cents(Math.max(0, -balance));
  const held = cents(Math.max(0, reserved));
  const unreserved = cents(Math.max(0, outstanding - held));
  const excess = cents(Math.max(0, held - outstanding));
  const coveragePct = outstanding === 0 ? 100 : Math.min(100, Math.floor((held / outstanding) * 100));
  return { outstanding, reserved: held, unreserved, excess, coveragePct };
}
