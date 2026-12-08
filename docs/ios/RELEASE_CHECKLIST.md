# Daftar periksa rilis

Aplikasi **belum siap dirilis**. Urutan yang disarankan:

## 1. Produksi
- [x] Deploy produksi berhasil lagi (8 Desember 2026, setelah #84). Penyebab kegagalan sebelumnya: kuota unggah paket
      gratis Vercel (`api-upload-free`). Migrasi database berjalan saat build, **sebelum** unggahan.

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
Widget, tata letak iPad, sinkronisasi inkremental. Lihat
[DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).
