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

Dipetakan dari 17 skenario wajib (dibaca dari judul/komentar tes; `db/tests` dijalankan CI, tidak di Mac ini).
"Sebagian" = aturannya ada, tetapi belum ada tes yang meniru skenario persis.

| # | Skenario | Tes yang ada | Status |
|---|----------|--------------|--------|
| 1 | Potong langsung dari Pocket | `db/tests/tahap10.sql`; iOS `PocketTests` (validasi) | Ada |
| 2 | Alokasi manual | `tahap10.sql`; `PocketTests` | Ada |
| 3 | Pindah antar-Pocket | `tahap10.sql` | Ada |
| 4 | Pocket banyak rekening | `tahap10.sql` | Ada |
| 5 | Belanja kartu kredit | `tahap23.sql` | Ada |
| 6 | Penyisihan sebagian | `tahap10.sql`; `PocketTests.testPartialReservation…` | Ada |
| 7 | Bayar kartu dari penyisihan | `tahap10.sql` | Sebagian (K1: tanpa Pocket cadangan) |
| 8 | Bayar kartu lintas bank | `tahap10.sql` | Sebagian |
| 9 | Transfer internal | `financial_rules.sql` | Ada |
| 10 | Beli investasi | `tahap24.sql` | Ada |
| 11 | Notifikasi email ganda | `inbox_items.dedupe_hash`; `client_ref` = id item | Ya (`tahap33.sql`, `tahap60.cjs`) |
| 12 | Sinkron offline berulang | `financial_rules.sql` (client_ref) | Ada (`client_ref`; iOS `OfflineTests`, belum diuji ke server asli) |
| 13 | Ubah/hapus transaksi terkait Pocket/kartu | `tahap10.sql` | Sebagian |
| 14 | Isolasi pengguna | `financial_rules.sql` dan tes RLS tiap tahap | Ada |
| 15 | Rekening kelebihan alokasi | `tahap10.sql` | Ada |
| 16 | Batalkan penyisihan | `tahap10.sql` | Ada |
| 17 | Operasi bersamaan web & iOS | `tahap22.sql` (sinkron); `if_version` | Sebagian |
