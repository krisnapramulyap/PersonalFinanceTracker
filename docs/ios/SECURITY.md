# Keamanan & privasi aplikasi iOS

Tinjauan kode pada 8 Desember 2026. Ini bukan uji penetrasi, dan sisi server tidak ditinjau ulang di sini
(lihat [PROJECT_AUDIT](PROJECT_AUDIT.md)).

## Yang disimpan di perangkat
| Data | Tempat | Perlindungan | Dihapus saat |
|------|--------|--------------|--------------|
| Token sesi & refresh | Keychain | `AfterFirstUnlockThisDeviceOnly` | keluar / sesi berakhir |
| Kunci Gemini (mode perangkat) | Keychain | `WhenUnlockedThisDeviceOnly` | keluar / sesi berakhir |
| Data baca untuk mode offline | Application Support/offline | `completeFileProtection`, tidak ikut cadangan | keluar, ganti ruang |
| Salinan sinkronisasi (SwiftData) | Application Support/sync, per akun & ruang | perlindungan berkas penuh, tidak ikut cadangan | keluar, akses ruang dicabut |
| Angka widget (dua teks nominal, nama ruang) | UserDefaults App Group, hanya bila diaktifkan | bawaan iOS; `privacySensitive` | keluar, ganti ruang, sembunyikan saldo, dimatikan |
| Kiriman menu Bagikan | folder App Group `inbox` | perlindungan berkas penuh | layar draf ditutup, keluar |
| Antrean transaksi offline | sama, per akun | sama | terkirim atau dibuang; **tetap ada setelah keluar** |
| Ekspor CSV/Excel | folder sementara | `completeFileProtection` | saat layar laporan ditutup |
| Cadangan JSON (seluruh data ruang) | folder sementara | `completeFileProtection` | saat layar Impor & cadangan ditutup |
| Pengaturan (AI, kunci aplikasi, pengingat, rekening per bank) | UserDefaults | bukan rahasia | — |

## Yang keluar dari perangkat
- Semua lewat server aplikasi ini (HTTPS, sesi `URLSession` ephemeral tanpa cookie). Klien tidak pernah
  terhubung langsung ke database.
- AI hanya bila diaktifkan: teks, foto struk (bila diizinkan), atau pertanyaan dikirim ke server lalu ke Google
  dengan **kunci milik pengguna**. Mode tersinkron menyimpan kunci terenkripsi di server.
- Suara: dikenali di perangkat bila didukung; selain itu diproses server Apple.
- Tidak ada SDK pihak ketiga, analitik, atau pelacakan. Aplikasi tidak menulis log.

## Pengaman
- Kunci Face ID/kode sandi opsional; layar ditutup saat aplikasi tidak aktif.
- Pengingat tidak menampilkan nama kecuali diaktifkan pengguna.
- Input teks/suara/foto/email selalu diperiksa pengguna sebelum disimpan.
- Pengalihan server (`-serverAddress`) hanya ada di build Debug.

## Risiko yang diterima / belum ditangani
- Tidak ada certificate pinning.
- Keluar saat offline hanya menghapus token di perangkat.
- Antrean offline akun yang keluar tetap di perangkat sampai akun itu masuk lagi (tidak bisa dibaca akun lain
  lewat aplikasi).
- Tidak ada deteksi jailbreak.

## Privacy manifest
`ios/SmartFinanceTracker/Resources/PrivacyInfo.xcprivacy`: tanpa pelacakan; UserDefaults (CA92.1); data yang
dikumpulkan dan terhubung ke akun (email, info keuangan, foto struk, isi lain) hanya untuk fungsi aplikasi.
Jawaban "App Privacy" di App Store Connect harus disamakan dengan ini.
