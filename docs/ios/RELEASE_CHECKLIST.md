# Daftar periksa rilis

Aplikasi **belum siap dirilis**. Urutan yang disarankan:

## 1. Perbaiki produksi
- [ ] Pastikan deploy produksi berhasil. Pada 8 Desember 2026 gagal karena kuota unggah paket gratis Vercel
      (`api-upload-free`, lebih dari 5000 berkas per 24 jam). Alur CI kini mengunggah satu arsip dan berhenti
      dengan pesan asli bila deploy gagal. Migrasi database berjalan saat build, **sebelum** unggahan.

## 2. Uji terhadap backend asli (belum pernah dilakukan untuk Phase 2–9)
- [ ] Simpan, ubah, hapus: transaksi, transfer, rekening, refund, lampiran
- [ ] Pocket, bayar kartu, anggaran, tabungan, utang, tagihan, langganan
- [ ] Investasi: aset, beli/jual/dividen, harga, impor CSV
- [ ] Refresh token, daftar & cabut sesi, antrean offline
- [ ] Panggilan Gemini dengan kunci sendiri; Gmail dengan akun asli

## 3. Perlu iPhone fisik
- [ ] Face ID, suara, kamera struk, notifikasi, Pintasan/Siri, NFC (Phase 6)
- [ ] VoiceOver dan performa

## 4. Perlu akun Apple Developer berbayar
- [ ] Tim & bundle ID, tanda tangan, arsip build Release (belum pernah dibuat)
- [ ] TestFlight
- [ ] App Store Connect: URL kebijakan privasi, jawaban App Privacy, tangkapan layar, akun demo untuk peninjau
- [ ] Hapus akun: iOS tidak menyediakan pendaftaran dan aplikasi (web maupun iOS) belum punya fitur hapus akun.
      Periksa ketentuan Apple 5.1.1(v) sebelum mengirim; bila diwajibkan, butuh endpoint server baru.

## Masih terbuka di produk
Widget, tata letak iPad, subkategori dan riwayat penyesuaian saldo di iOS. Lihat
[DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).
