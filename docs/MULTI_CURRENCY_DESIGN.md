# Rancangan multi-mata uang (usulan, belum diimplementasikan)

Status: **usulan, menunggu keputusan pemilik produk**. Fitur ini menyentuh logika keuangan dan skema produksi, jadi tidak dikerjakan sebelum disetujui (lihat `CLAUDE.md`).

## Keadaan sekarang
- Seluruh nominal dianggap satu mata uang. `profiles.currency` (default `IDR`) hanya mengatur tampilan (`src/lib/format.ts`).
- Saldo diturunkan dari transaksi (`numeric(18,2)`), tidak disimpan. Aturan kas di `docs/FINANCIAL_RULES.md` tetap berlaku.

## Prinsip
1. **Satu mata uang dasar per ruang** (bawaan `profiles.currency`). Semua laporan, anggaran, Kekayaan bersih, dan ringkasan memakai nilai dasar.
2. **Rekening punya mata uang** (`accounts.currency`, bawaan = mata uang dasar). Saldo rekening ditampilkan dalam mata uangnya sendiri, ditambah ekuivalen dasar.
3. **Kurs dibekukan per transaksi**: transaksi di rekening bermata uang asing menyimpan `fx_rate` (asing → dasar) pada saat transaksi. Nilai dasar = `amount * fx_rate`, dibulatkan 2 desimal. Mengubah kurs di masa depan tidak mengubah transaksi lama.
4. **Transfer lintas mata uang** adalah transfer, bukan pemasukan/pengeluaran. Selisih kurs ditampung di kolom `fx_rate` dua sisi (nominal keluar dan masuk keduanya tersimpan); tidak ada laba/rugi kurs dicatat sebagai pengeluaran konsumsi. Selisih kurs terealisasi dilaporkan terpisah (opsional, tahap 2).
5. **Pocket mengikuti mata uang rekeningnya.** Investasi tetap dalam mata uang dasar pada tahap 1.

## Skema usulan (migrasi baru, belum dibuat)
```sql
alter table accounts add column currency text not null default 'IDR' check (char_length(currency) = 3);
alter table transactions add column fx_rate numeric(18,8) not null default 1 check (fx_rate > 0);
alter table transactions add column base_amount numeric(18,2) generated always as (round(amount * fx_rate, 2)) stored;
create table fx_rates (day date not null, from_ccy text not null, to_ccy text not null, rate numeric(18,8) not null, source text not null, primary key (day, from_ccy, to_ccy));
```
- `fx_rates` hanya referensi untuk mengisi kurs bawaan form; sumber kebenaran tetap `transactions.fx_rate`.
- Kebijakan RLS memakai pola `user_id = app_uid()` yang sama; `fx_rates` bersifat baca-saja untuk `app_user`.
- Baris lama: `fx_rate = 1`, mata uang rekening = mata uang dasar, sehingga tidak ada perubahan angka.

## Dampak yang harus diuji
- View/fungsi saldo, `pocket_balances`, ringkasan bulanan, anggaran, laporan, ekspor, impor CSV, kartu kredit, utang/piutang, API v1 (`currency`, `fx_rate`, `base_amount`), dan sinkronisasi iOS.
- Aturan: transfer bukan pemasukan/pengeluaran; pembayaran kartu tidak dihitung dua kali; Pocket bukan aset tambahan (semuanya harus tetap benar di nilai dasar).
- Tes SQL: pembulatan, kurs nol/negatif ditolak, rekening asing tidak bocor lintas pengguna, nilai dasar identik dengan perilaku lama saat `fx_rate = 1`.

## Tahap
1. Rekening berbahasa mata uang + kurs manual per transaksi + nilai dasar di semua laporan.
2. Kurs otomatis (sumber publik, disimpan di `fx_rates`) dan laporan selisih kurs.
3. Investasi dan anggaran per mata uang.

## Keputusan yang dibutuhkan
- Setuju satu mata uang dasar per ruang dan kurs dibekukan per transaksi?
- Mata uang apa saja yang didukung di tahap 1 (mis. IDR, USD, SGD, MYR, EUR, JPY, SAR)?
- Kurs manual saja dulu, atau langsung otomatis (butuh sumber kurs dan kuncinya)?
