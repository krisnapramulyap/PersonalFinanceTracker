# Smart Finance Tracker — iOS

Klien SwiftUI (iOS 17+) untuk API `/api/v1`. Kontrak: `docs/ios/API_CONTRACT.md`; rencana & progres di `docs/ios/`.

Buka `SmartFinanceTracker.xcodeproj`, pilih simulator atau iPhone, lalu Run.
Masuk dengan akun yang sudah ada. Aplikasi selalu memakai server produksi (Vercel).
Khusus build Debug, server lain bisa dipakai lewat argumen peluncuran `-serverAddress http://127.0.0.1:3000`.

## Sudah ada
Masuk/keluar dengan token berotasi (Keychain), daftar & cabut perangkat, kunci Face ID opsional, ringkasan (saldo likuid,
kekayaan bersih dan rinciannya), rekening (tambah, ubah, nonaktif, hapus, sesuaikan saldo), transaksi (saring jenis/rekening/kategori,
cari, ubah, hapus, refund, lampiran foto), tambah pemasukan/pengeluaran/transfer dengan biaya admin (idempoten),
kategori, Pocket (alokasi, pindah, jadwal, 3 metode saat belanja, riwayat), kartu kredit (limit & tanggal, penyisihan,
pembayaran), anggaran per bulan (salin bulan lalu), target tabungan, utang/piutang, tagihan, langganan,
laporan dengan ekspor CSV, daftar pengingat, pindah ruang keuangan, mode gelap.

## Belum ada
Lihat `docs/ios/DEVELOPMENT_ROADMAP.md`.

## Tes
    xcodebuild -project SmartFinanceTracker.xcodeproj -scheme SmartFinanceTracker -destination 'platform=iOS Simulator,name=iPhone 17' test
