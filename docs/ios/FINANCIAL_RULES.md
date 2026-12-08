# Aturan Keuangan (sebagaimana berjalan di server)

Basis kas. Server adalah penentu; iOS tidak menduplikasi hitungan.

## Saldo & jenis transaksi
- Saldo = saldo awal + jumlah `signed_amount`.
- Jenis: income, expense, transfer_in/out, debt_in/out/repay/collect.
- Utang/piutang hanya menggerakkan kas, bukan pemasukan/pengeluaran.

## Transfer
Bukan pemasukan/pengeluaran, idempoten. Biaya admin dicatat sebagai pengeluaran terpisah
(kategori `expense.admin_fee` / "Biaya Admin" / "Admin Fee").

## Pocket
- Bagian dari saldo rekening, bukan aset tambahan.
- Belum dialokasikan = saldo − total Pocket − penyisihan kartu yang masih ditahan.
- Pengeluaran: `direct` (kurangi Pocket), `manual` (catat, atur sendiri), `unallocated`.
- Ubah/hapus transaksi menyesuaikan Pocket; rekening tak bisa diganti bila alokasi `direct`.

## Kartu kredit
- Belanja = pengeluaran; pembayaran = transfer (tidak dihitung dua kali).
- Penyisihan opsional (`held` → `used`/`released`), bukan pengeluaran. Total per belanja ≤ nominalnya;
  pemakaian harus utuh dan ≤ pembayaran; menghapus pembayaran mengembalikannya ke `held`.

## Refund
Kas masuk (income tanpa kategori) tertaut ke pengeluaran asal; di laporan & anggaran dihitung sebagai
pengeluaran negatif (`pl_entries`), bukan pemasukan. Total refund ≤ nominal asal.

## Investasi & kekayaan bersih
- Beli investasi bukan pengeluaran konsumsi; harga rata-rata.
- Kekayaan bersih = rekening non-kartu non-investasi + lebih bayar kartu + nilai pasar investasi (modal bila
  belum ada harga) + piutang − tagihan kartu − utang.

## Perbedaan dengan prompt
1. `total_balance` dasbor mencakup kartu kredit dan modal investasi, bukan hanya saldo likuid (K3).
2. Rumus "belum dialokasikan" di prompt tidak mengurangi penyisihan kartu; server mengurangi (pertahankan).
3. Cadangan kartu = entitas terpisah, bukan Pocket (K1).

## Skenario uji
17 skenario wajib di prompt dipetakan ke `db/tests` dan tes iOS pada Phase 2–3; belum dipetakan satu per satu
dan belum dijalankan di Mac ini.
