# Rancangan multi-mata uang (usulan, belum diimplementasikan)

Status: **tahap 1 diimplementasikan** (kurs manual; mata uang IDR, USD, SGD, MYR, EUR, JPY, SAR). Keputusan pemilik produk: ikuti usulan (kurs manual dulu).

## Keadaan sekarang
- Seluruh nominal dianggap satu mata uang. `profiles.currency` (default `IDR`) hanya mengatur tampilan (`src/lib/format.ts`).
- Saldo diturunkan dari transaksi (`numeric(18,2)`), tidak disimpan. Aturan kas di `docs/FINANCIAL_RULES.md` tetap berlaku.

## Prinsip
1. **Satu mata uang dasar per ruang** (bawaan `profiles.currency`). Semua laporan, anggaran, Kekayaan bersih, dan ringkasan memakai nilai dasar.
2. **Rekening punya mata uang** (`accounts.currency`, bawaan = mata uang dasar). Saldo rekening ditampilkan dalam mata uangnya sendiri, ditambah ekuivalen dasar.
3. **Kurs dibekukan per transaksi**: transaksi di rekening bermata uang asing menyimpan `fx_rate` (asing → dasar) pada saat transaksi. Nilai dasar = `amount * fx_rate`, dibulatkan 2 desimal. Mengubah kurs di masa depan tidak mengubah transaksi lama.
4. **Transfer lintas mata uang** adalah transfer, bukan pemasukan/pengeluaran. Selisih kurs ditampung di kolom `fx_rate` dua sisi (nominal keluar dan masuk keduanya tersimpan); tidak ada laba/rugi kurs dicatat sebagai pengeluaran konsumsi. Selisih kurs terealisasi dilaporkan terpisah (opsional, tahap 2).
5. **Pocket mengikuti mata uang rekeningnya.** Investasi tetap dalam mata uang dasar pada tahap 1.

## Skema (diimplementasikan di migrasi `0037_multi_currency.sql`)
Keputusan implementasi: agar seluruh laporan, anggaran, kekayaan bersih, view saldo, dan fungsi yang sudah ada tetap benar tanpa diubah,
**`transactions.amount` dan `accounts.initial_balance` tetap berisi nilai dalam mata uang dasar (IDR)**. Nilai asli dan kurs beku disimpan di tabel samping
(menggantikan rancangan awal `base_amount` generated + `fx_rates`):

- `account_currency(account_id, currency, initial_native, initial_rate)`: hanya rekening bermata uang asing (IDR bukan "asing").
- `transaction_fx(transaction_id, currency, original_amount, fx_rate)`: satu baris per transaksi di rekening asing. Nilai dasar = `transactions.amount` (dibulatkan 2 desimal dari `original_amount * fx_rate`).
- Trigger `transactions_fx_default`: transaksi di rekening asing yang dibuat lewat jalur lain (tagihan, utang, impor) otomatis mendapat baris kurs dari petunjuk sesi (`app.fx_rates`) atau kurs terakhir rekening. Trigger `transactions_fx_amount`: mengubah nominal dasar memperbarui nilai asli pada kurs beku.
- View `account_native_balances`: saldo dalam mata uang rekening. Saldo dasar tetap `account_balances.balance`.
- RLS `user_id = app_uid()` pada kedua tabel; baris lama dan rekening IDR tidak berubah.
- Transfer lintas mata uang: nilai dasar kedua sisi sama (nominal asal × kurs, atau nominal IDR); kurs sisi tujuan = nilai dasar / nominal diterima.

Batasan tahap 1: Pocket dan reservasi kartu kredit tetap dalam nilai dasar; sinkronisasi inkremental iOS (`/api/sync`) belum membawa tabel samping; mata uang rekening tidak bisa diubah setelah dibuat; mengedit transaksi asing mengubah nilai dasarnya (nilai asli mengikuti kurs beku).

## Dampak yang harus diuji
- View/fungsi saldo, `pocket_balances`, ringkasan bulanan, anggaran, laporan, ekspor, impor CSV, kartu kredit, utang/piutang, API v1 (`currency`, `fx_rate`, `base_amount`), dan sinkronisasi iOS.
- Aturan: transfer bukan pemasukan/pengeluaran; pembayaran kartu tidak dihitung dua kali; Pocket bukan aset tambahan (semuanya harus tetap benar di nilai dasar).
- Tes SQL: pembulatan, kurs nol/negatif ditolak, rekening asing tidak bocor lintas pengguna, nilai dasar identik dengan perilaku lama saat `fx_rate = 1`.

## Tahap
0. (selesai) Saran kurs otomatis di form (Frankfurter); kurs tetap dibekukan dari yang diisi pengguna.
1. Rekening berbahasa mata uang + kurs manual per transaksi + nilai dasar di semua laporan.
2. Kurs otomatis (sumber publik, disimpan di `fx_rates`) dan laporan selisih kurs.
3. Investasi dan anggaran per mata uang.

## Keputusan yang dibutuhkan
- Setuju satu mata uang dasar per ruang dan kurs dibekukan per transaksi?
- Mata uang apa saja yang didukung di tahap 1 (mis. IDR, USD, SGD, MYR, EUR, JPY, SAR)?
- Kurs manual saja dulu, atau langsung otomatis (butuh sumber kurs dan kuncinya)?
