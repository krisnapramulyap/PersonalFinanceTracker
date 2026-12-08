# Smart Finance Tracker — iOS

Klien SwiftUI (iOS 17+) untuk API `/api/v1`. Kontrak: `docs/ios/API_CONTRACT.md`; rencana & progres di `docs/ios/`.

Buka `SmartFinanceTracker.xcodeproj`, pilih simulator atau iPhone, lalu Run.
Di layar masuk isi alamat server (mis. `nama-app.vercel.app`, atau `http://127.0.0.1:3000` untuk server lokal di simulator) dan akun yang sudah ada.

## Sudah ada
Masuk/keluar dengan token berotasi (Keychain), daftar & cabut perangkat, kunci Face ID opsional, ringkasan (saldo likuid,
kekayaan bersih), rekening (baca), transaksi (filter, cari, hapus), tambah pemasukan/pengeluaran/transfer (idempoten),
anggaran bulanan, pindah ruang keuangan, mode gelap.

## Belum ada
Lihat `docs/ios/DEVELOPMENT_ROADMAP.md`.

## Tes
    xcodebuild -project SmartFinanceTracker.xcodeproj -scheme SmartFinanceTracker -destination 'platform=iOS Simulator,name=iPhone 17' test
