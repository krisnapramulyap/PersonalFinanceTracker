# Progres

**Phase saat ini:** 1 selesai (8 Desember 2026).
**Phase berikutnya:** 2.

## Selesai
- Phase 0: audit & rencana.
- Phase 1: `main` digabung; refresh token berotasi; layar Perangkat & sesi; folder baru; warna terang/gelap;
  5 tab + tambah cepat; kunci Face ID; target XCTest. Sudah di-push ke `feat/ios-app` (belum ada PR).

## Belum
Lihat [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).

## Hasil tes
- `xcodebuild test` (Simulator iPhone 17): 17/17 lulus.
- Dicek di Simulator dengan **server tiruan lokal**: masuk, kelima tab, form tambah, perangkat & sesi,
  pembaruan token setelah 401, Face ID tiruan (aktif, terkunci setelah pindah aplikasi, buka), mode gelap (Ringkasan), keluar.
- **Belum diuji terhadap backend asli**: refresh token dan daftar/cabut sesi.
- Pencabutan sesi belum ditekan di Simulator. Tes web/database tidak dijalankan di Mac ini.

## Masalah diketahui
T3–T9 di [PROJECT_AUDIT](PROJECT_AUDIT.md) (T1 dan T2 sudah ditangani).
- Keluar akun saat offline hanya menghapus token di perangkat; sesi di server tetap ada sampai kedaluwarsa atau dicabut.
- Bila jaringan putus tepat saat token dirotasi, server dapat menganggap pemakaian ulang dan meminta masuk lagi.

## Penghalang
Disk hampir penuh; NFC butuh iPhone fisik & (kemungkinan) akun developer berbayar.

## Kredensial
Belum ada yang dibutuhkan untuk Phase 1 kecuali Anda ingin login Google native.

## Keputusan (disetujui)
- K1: penyisihan kartu kredit dipertahankan.
- K2: iOS tidak memakai kunci Gemini milik developer; web diputuskan terpisah.
- K3: angka utama iOS = saldo likuid.
- K4: urutan phase sesuai roadmap.
