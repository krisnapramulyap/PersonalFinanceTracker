# Progres

**Phase saat ini:** 7 sebagian (8 Desember 2026): kode ada, belum diuji dengan Gmail. Phase 6 (NFC) ditunda.
**Phase berikutnya:** 8.

## Selesai
- Phase 0: audit & rencana.
- Phase 1: `main` digabung; refresh token berotasi; Perangkat & sesi; 5 tab; kunci Face ID; XCTest.
- Phase 2: rekening, ubah/hapus transaksi dengan kontrol versi, refund, lampiran foto, biaya transfer,
  kategori, rincian kekayaan bersih. Alamat server dikunci ke Vercel dan tidak ditampilkan.
- Phase 3: Pocket dan kartu kredit (lihat batasan di roadmap).
- Phase 4: anggaran, tabungan, utang/piutang, tagihan, langganan, laporan, pengingat (batasan di roadmap).
- Phase 5: input teks/suara/struk dengan layar periksa, pengaturan Gemini (kunci milik pengguna), asisten keuangan.
- Phase 7 (sebagian): sambung Gmail, parser umum, kotak tinjau, deteksi duplikat ([EMAIL_INTEGRATION](../EMAIL_INTEGRATION.md)).

## Belum
Lihat [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).

## Hasil tes
- `xcodebuild test` (Simulator iPhone 17): 57/57 lulus.
- Dicek di Simulator dengan **server tiruan lokal**: masuk, ringkasan, detail & form ubah transaksi, rekening dan
  form penyesuaian saldo, dialog hapus kategori, form transfer, keluar.
- Belum ditekan di Simulator: menyimpan perubahan, refund, unggah/pratinjau/hapus lampiran, tambah rekening, filter.
- Phase 3 dicek tampilannya: pilihan alokasi di form belanja, daftar & detail Pocket, layar kartu, form bayar kartu.
- Belum ditekan di Simulator: semua tombol simpan Phase 3 (alokasi, pindah, jadwal, penyisihan, data kartu, bayar).
- Phase 4 dicek tampilannya: menu Rencana, anggaran, daftar tabungan, daftar & form utang, detail & form bayar tagihan,
  laporan (bagian atas), pengingat.
- Belum dibuka/ditekan di Simulator: semua tombol simpan Phase 4, detail tabungan dan utang, layar langganan, ekspor CSV.
- Phase 5 dicoba di Simulator: menu "+", kalimat menjadi 2 draf dan satu disimpan, pindai struk dari gambar buatan
  (dibaca di perangkat), uji & simpan kunci palsu, pertanyaan ke asisten, penolakan izin suara.
- Belum diuji: suara sungguhan, kamera pemindai, mode kunci tersinkron, baca kalimat/struk lewat AI di layar,
  **panggilan Gemini asli**, menyimpan draf struk.
- `node --experimental-strip-types --test src/server/ai-vault.test.ts src/lib/nlp/ios-bundle.test.ts`: 6/6 lulus.
- Phase 7 dicoba di Simulator: daftar kotak tinjau dan menyimpan satu transaksi dari email tiruan.
  Typecheck dan tes unit server 201 lulus di Mac ini. CI branch (run 47981822962, tanpa deploy): tes database dan e2e
  lulus, termasuk `tahap29.sql` dan `e2e/tahap54.cjs`; `e2e` tahap 28 sempat gagal sekali lalu lulus saat diulang.
- Belum diuji: izin Google (layar sambung), email bank asli, abaikan, putuskan.
- **Belum diuji terhadap backend asli**: semua fitur Phase 2–7, refresh token, daftar/cabut sesi.
- Tes web/database tidak dijalankan di Mac ini.

## Masalah diketahui
- `main` sudah punya kotak masuk email (tempel manual, `inbox_items`, migrasi 0025–0028) yang tumpang tindih dengan
  Phase 7 di branch ini. Gabungkan `main` dan sambungkan Gmail ke kotak masuk itu sebelum merge.
- Tambah/pindah alokasi Pocket dan penyisihan tidak punya kunci idempotensi di server; bila jaringan putus,
  iOS meminta memeriksa saldo dulu, bukan mengirim ulang.
- Hal yang sama untuk membuat target tabungan, tagihan, dan langganan baru: iOS meminta memeriksa daftar dulu.
T3–T9 di [PROJECT_AUDIT](PROJECT_AUDIT.md) (T1 dan T2 sudah ditangani).
- Keluar akun saat offline hanya menghapus token di perangkat; sesi di server tetap ada sampai kedaluwarsa atau dicabut.
- Bila jaringan putus tepat saat token dirotasi, server dapat menganggap pemakaian ulang dan meminta masuk lagi.

- Penjaga `x-ai-byok` ada di server (`src/server/ai-vault.ts`) dan baru berlaku setelah di-merge & deploy. Sebelum itu,
  pada mode tersinkron, kunci tersimpan yang gagal didekripsi membuat server memakai kunci server. Mode perangkat aman.

## Penghalang
Disk hampir penuh; NFC butuh iPhone fisik & (kemungkinan) akun developer berbayar.

## Kredensial
Fitur AI butuh kunci Gemini milik Anda, dimasukkan di aplikasi (Lainnya → AI), bukan di chat atau repo. Mode tersinkron
butuh `AI_KEY_VAULT_SECRET` di server. Selain itu belum ada, kecuali Anda ingin login Google native.

## Keputusan (disetujui)
- K1: penyisihan kartu kredit dipertahankan.
- K2: iOS tidak memakai kunci Gemini milik developer; web diputuskan terpisah.
- K3: angka utama iOS = saldo likuid.
- K4: urutan phase sesuai roadmap.
