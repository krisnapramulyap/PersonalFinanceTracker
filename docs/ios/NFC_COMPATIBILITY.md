# Kelayakan NFC e-money (V2.0 §36)

8 Desember 2026. Hasil penelusuran web singkat. **Tidak ada kartu yang diuji; tidak ada kartu yang dinyatakan
didukung.**

| Kartu | Teknologi tag | Perintah baca resmi dari penerbit | Diuji |
|-------|---------------|-----------------------------------|-------|
| Mandiri e-money | belum diverifikasi | tidak ditemukan | belum |
| BCA Flazz | belum diverifikasi | tidak ditemukan | belum |
| BRI BRIZZI | belum diverifikasi | tidak ditemukan | belum |
| BNI TapCash | belum diverifikasi | tidak ditemukan | belum |

## Yang diketahui
- Ada aplikasi pihak ketiga di App Store yang menyatakan bisa membaca saldo keempat kartu di iPhone
  ([Emoney Info](https://apps.apple.com/my/app/emoney-info-nfc-card-reader/id6762184913)). Itu klaim pembuatnya,
  menandakan mungkin bisa, bukan bukti protokolnya terbuka.
- Core NFC menolak AID terkait pembayaran menurut laporan di
  [forum Apple](https://developer.apple.com/forums/thread/817739).
- Akun gratis dilaporkan gagal memulai sesi NFC
  ([forum Apple](https://developer.apple.com/forums/thread/824273)); anggap butuh akun berbayar.

## Langkah saat ada iPhone fisik dan akun berbayar
1. Aktifkan capability NFC Tag Reading.
2. Deteksi saja: catat jenis tag (ISO 7816 / MIFARE / FeliCa) tiap kartu.
3. Cari dokumentasi resmi penerbit. Tanpa itu, putuskan bersama apakah perintah baca yang beredar boleh dipakai —
   spesifikasi hanya mengizinkan perintah yang terdokumentasi publik dan operasi baca yang sah.
4. Tanpa kecocokan: tetap pembaruan saldo manual (penyesuaian saldo sudah ada).

Tidak akan dibuat: penulisan kartu, top-up, emulasi pembayaran, atau pembobolan pengaman kartu.
