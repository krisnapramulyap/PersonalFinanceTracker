# Progres

**Phase saat ini:** 3 selesai (8 Desember 2026); Phase 2–3 diuji hanya dengan server tiruan.
**Phase berikutnya:** 4.

## Selesai
- Phase 0: audit & rencana.
- Phase 1: `main` digabung; refresh token berotasi; Perangkat & sesi; 5 tab; kunci Face ID; XCTest.
- Phase 2: rekening, ubah/hapus transaksi dengan kontrol versi, refund, lampiran foto, biaya transfer,
  kategori, rincian kekayaan bersih. Alamat server dikunci ke Vercel dan tidak ditampilkan.
- Phase 3: Pocket dan kartu kredit (lihat batasan di roadmap).

## Belum
Lihat [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).

## Hasil tes
- `xcodebuild test` (Simulator iPhone 17): 38/38 lulus.
- Dicek di Simulator dengan **server tiruan lokal**: masuk, ringkasan, detail & form ubah transaksi, rekening dan
  form penyesuaian saldo, dialog hapus kategori, form transfer, keluar.
- Belum ditekan di Simulator: menyimpan perubahan, refund, unggah/pratinjau/hapus lampiran, tambah rekening, filter.
- Phase 3 dicek tampilannya: pilihan alokasi di form belanja, daftar & detail Pocket, layar kartu, form bayar kartu.
- Belum ditekan di Simulator: semua tombol simpan Phase 3 (alokasi, pindah, jadwal, penyisihan, data kartu, bayar).
- **Belum diuji terhadap backend asli**: semua fitur Phase 2–3, refresh token, daftar/cabut sesi.
- Tes web/database tidak dijalankan di Mac ini.

## Masalah diketahui
- Tambah/pindah alokasi Pocket dan penyisihan tidak punya kunci idempotensi di server; bila jaringan putus,
  iOS meminta memeriksa saldo dulu, bukan mengirim ulang.
T3–T9 di [PROJECT_AUDIT](PROJECT_AUDIT.md) (T1 dan T2 sudah ditangani).
- Keluar akun saat offline hanya menghapus token di perangkat; sesi di server tetap ada sampai kedaluwarsa atau dicabut.
- Bila jaringan putus tepat saat token dirotasi, server dapat menganggap pemakaian ulang dan meminta masuk lagi.

## Penghalang
Disk hampir penuh; NFC butuh iPhone fisik & (kemungkinan) akun developer berbayar.

## Kredensial
Belum ada yang dibutuhkan sampai Phase 3 kecuali Anda ingin login Google native.

## Keputusan (disetujui)
- K1: penyisihan kartu kredit dipertahankan.
- K2: iOS tidak memakai kunci Gemini milik developer; web diputuskan terpisah.
- K3: angka utama iOS = saldo likuid.
- K4: urutan phase sesuai roadmap.
