# Smart Finance Tracker — iOS

Klien SwiftUI (iOS 17+) untuk API `/api/v1`. Kontrak: `docs/ios/API_INTEGRATION.md`; rencana & progres di `docs/ios/`.

Buka `SmartFinanceTracker.xcodeproj`, pilih simulator atau iPhone, lalu Run.
Masuk dengan akun yang sudah ada. Aplikasi selalu memakai server produksi (Vercel).
Khusus build Debug, server lain bisa dipakai lewat argumen peluncuran `-serverAddress http://127.0.0.1:3000`.

## Sudah ada
Masuk/keluar dengan token berotasi (Keychain), daftar & cabut perangkat, kunci Face ID opsional, ringkasan (saldo likuid,
kekayaan bersih dan rinciannya), rekening (tambah, ubah, nonaktif, hapus, sesuaikan saldo), transaksi (saring jenis/rekening/kategori,
cari, ubah, hapus, refund, lampiran foto), tambah pemasukan/pengeluaran/transfer dengan biaya admin (idempoten),
kategori, Pocket (alokasi, pindah, jadwal, 3 metode saat belanja, riwayat), kartu kredit (limit & tanggal, penyisihan,
pembayaran), anggaran per bulan (salin bulan lalu), target tabungan, utang/piutang, tagihan, langganan,
laporan dengan ekspor CSV, daftar pengingat, pindah ruang keuangan, mode gelap,
input teks/suara/pindai struk (selalu diperiksa sebelum disimpan), Gemini dengan kunci sendiri, asisten keuangan,
kotak masuk bank (tempel notifikasi; Gmail perlu disiapkan di server: `docs/EMAIL_INTEGRATION.md`),
investasi (aset, beli/jual/dividen, harga manual, impor CSV), antrean transaksi saat offline, Pintasan/Siri,
pengingat jatuh tempo.

## Parser bersama
`SmartFinanceTracker/Resources/SmartInput.js` dibuat dari parser web. Setelah mengubah `src/lib/nlp/` atau
`src/lib/category-keys.ts`, `src/lib/investment-import.ts`, jalankan `node scripts/build-ios-parser.mjs` (tes unit gagal bila terlupa).

## Belum ada
Lihat `docs/ios/DEVELOPMENT_ROADMAP.md`.

## Tes
    xcodebuild -project SmartFinanceTracker.xcodeproj -scheme SmartFinanceTracker -destination 'platform=iOS Simulator,name=iPhone 17' test
