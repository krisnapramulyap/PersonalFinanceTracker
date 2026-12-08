# Smart Finance Tracker — iOS

Klien SwiftUI (iOS 17+) untuk API `/api/v1`. Kontrak: `docs/IOS_INTEGRATION_GUIDE.md`.

Buka `SmartFinanceTracker.xcodeproj`, pilih simulator atau iPhone, lalu Run.
Di layar masuk isi alamat server (mis. `nama-app.vercel.app`, atau `http://127.0.0.1:3000` untuk server lokal di simulator) dan akun yang sudah ada.

## Sudah ada
Masuk/keluar (token di Keychain), dasbor dan kekayaan bersih, riwayat transaksi (filter, cari, hapus),
catat pemasukan/pengeluaran/transfer (idempoten dengan `client_ref`), anggaran bulanan, pindah ruang keuangan (dari Dasbor).

## Belum ada
Sinkronisasi offline, Pocket, utang/piutang, tagihan, langganan, tabungan, laporan, kelola ruang (buat/undang),
daftar/lupa sandi, login Google, AI, ubah transaksi, bahasa Inggris. Zona waktu tetap Asia/Jakarta.

## Tes lapisan data (tanpa simulator)
    bash Tests/run.sh
