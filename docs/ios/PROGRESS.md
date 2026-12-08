# Progres

**V2.0:** spesifikasi baru diterima 8 Desember 2026; Phase 0 (audit) selesai — [V2_PHASE0](V2_PHASE0.md). Tahap A selesai kecuali pendaftaran akun; sebagian C
(tampilan, sembunyikan saldo, haptik) selesai. Tahap B (kelola ruang) selesai. Tahap C selesai. Tahap D selesai kecuali lapisan repository. Berikutnya tahap E (Share Extension,
widget, tautan dalam, iPad).
Catatan di bawah masih memakai penomoran spesifikasi sebelumnya.

**Phase saat ini:** 9 sebagian (8 Desember 2026): tanpa widget dan tata letak iPad. Phase 7 sebagian (Gmail belum diuji asli). Phase 6 (NFC) ditunda.
**Phase 10 sebagian:** pengerasan yang bisa dilakukan tanpa iPhone fisik/akun berbayar ([RELEASE_CHECKLIST](RELEASE_CHECKLIST.md)).

## Selesai
- Phase 0: audit & rencana.
- Phase 1: `main` digabung; refresh token berotasi; Perangkat & sesi; 5 tab; kunci Face ID; XCTest.
- Phase 2: rekening, ubah/hapus transaksi dengan kontrol versi, refund, lampiran foto, biaya transfer,
  kategori, rincian kekayaan bersih. Alamat server dikunci ke Vercel dan tidak ditampilkan.
- Phase 3: Pocket dan kartu kredit (lihat batasan di roadmap).
- Phase 4: anggaran, tabungan, utang/piutang, tagihan, langganan, laporan, pengingat (batasan di roadmap).
- Phase 5: input teks/suara/struk dengan layar periksa, pengaturan Gemini (kunci milik pengguna), asisten keuangan.
- Phase 7 (sebagian): `main` digabung; kotak masuk bank di iOS (tempel manual) dan Gmail yang mengisi kotak masuk yang
  sama ([EMAIL_INTEGRATION](../EMAIL_INTEGRATION.md)).
- Phase 8: investasi (portofolio, alokasi, detail, beli/jual/dividen, harga manual, impor CSV). Tanpa perubahan server.
- Phase 9 (sebagian): antrean offline, data tersimpan, Pintasan, pengingat jatuh tempo lokal.
- Phase 10 (sebagian): privacy manifest, [tinjauan keamanan](SECURITY.md), perbaikan teks besar.

## Belum
Lihat [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).

## Hasil tes
- `xcodebuild test` (Simulator iPhone 17): 94/94 lulus.
- Tahap D di Simulator: sinkronisasi terpanggil saat aplikasi dibuka, lalu server tiruan dimatikan dan riwayat tetap
  tampil dari salinan lokal. Belum: sinkronisasi dengan backend asli, pemicu jaringan pulih.
- Tahap C di Simulator (server tiruan): form "Catat lagi", riwayat penyesuaian, daftar & menu subkategori. Belum
  ditekan: menyimpan salinan, membuat atau memindahkan subkategori.
- Kelola ruang di Simulator (server tiruan): daftar, undangan, anggota, simpan izin, dialog hapus. Belum ditekan:
  buat ruang, undang, terima/tolak, ganti nama, hapus, keluarkan, keluar ruang.
- Login web dari tombol sampai Ringkasan, sembunyikan saldo, dan pengaturan tampilan dicek di Simulator (server
  tiruan). Belum: login Google asli, haptik, tautan lupa sandi.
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
- Sambungan Gmail memakai server dari `main` (#79); iOS hanya menampilkan status dan memeriksa email baru.
- Belum diuji: izin Google (layar sambung) dan email bank asli.
- Dicoba di salinan uji terpisah (server tiruan): portofolio, detail aset dan grafik harga, mode offline, mencatat saat
  offline lalu terkirim otomatis, layar Lainnya, Kotak masuk.
- Belum ditekan: form investasi, impor CSV, izin dan munculnya notifikasi, Pintasan/Siri.
- **Belum diuji terhadap backend asli**: semua fitur Phase 2–9, refresh token, daftar/cabut sesi.
- Tes web/database tidak dijalankan di Mac ini; dijalankan CI.
- Teks ukuran aksesibilitas + mode gelap dicek di Ringkasan, Transaksi, Rekening; layar lain belum. VoiceOver belum.
- Build Release/arsip belum dibuat.

## Masalah diketahui
- Tambah/pindah alokasi Pocket dan penyisihan tidak punya kunci idempotensi di server; bila jaringan putus,
  iOS meminta memeriksa saldo dulu, bukan mengirim ulang.
- Hal yang sama untuk membuat target tabungan, tagihan, dan langganan baru: iOS meminta memeriksa daftar dulu.
T3–T9 di [PROJECT_AUDIT](PROJECT_AUDIT.md) (T1 dan T2 sudah ditangani).
- Keluar akun saat offline hanya menghapus token di perangkat; sesi di server tetap ada sampai kedaluwarsa atau dicabut.
- Bila jaringan putus tepat saat token dirotasi, server dapat menganggap pemakaian ulang dan meminta masuk lagi.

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
- Server: aset yang diisi manual lalu diberi transaksi dihitung ulang hanya dari transaksi (iOS memperingatkan).
- Deploy produksi sempat gagal karena kuota unggah Vercel; berhasil lagi setelah perbaikan alur CI (#84).

## Tahap E, bagian 1 (8 Desember 2026)
- Widget tambah cepat, tautan dalam, bilah samping iPad. 97/97 tes lulus.
- Dicek di Simulator: tautan pemasukan membuka formulirnya; widget terdaftar di sistem.
- Belum dicek: tampilan widget di layar utama (galeri widget Simulator kosong), tata letak iPad.
- Berikutnya: Share Extension dan widget angka, keduanya butuh App Group.

## Tahap E, bagian 2: menu Bagikan (8 Desember 2026)
- Share Extension dan App Group. 101/101 tes lulus.
- Dicek di Simulator: kiriman teks di folder App Group membuka layar draf dan terhapus setelah ditutup.
- Belum dicek: memilih Smart Finance dari menu Bagikan sistem (aplikasi Foto Simulator tidak tampil), kiriman gambar,
  penandatanganan App Group di iPhone dengan akun gratis.

## Tahap E, bagian 3: widget ringkasan (8 Desember 2026)
- Saldo likuid dan pengeluaran bulan ini, pilihan pengguna (mati bawaan). 105/105 tes lulus.
- Dicek di Simulator: angka tertulis di App Group sesuai Ringkasan saat dinyalakan.
- Belum dicek: tampilan widget di layar utama, sakelar di Lainnya lewat sentuhan.

## Tahap F: berkas dan wawasan (8 Desember 2026)
- Impor mutasi, cadangan JSON, ekspor Excel, Wawasan; jadwal Pocket sudah ada sebelumnya. 109/109 tes lulus.
- Dicek di Simulator (data uji): layar Wawasan, Impor & cadangan, riwayat impor, lembar impor.
- Belum dicek: memilih berkas nyata, membuat cadangan/ekspor lewat sentuhan, semuanya terhadap backend asli.
- Berikutnya: tahap G–J butuh perubahan backend dan migrasi; masing-masing menunggu persetujuan.

## Tahap G: periode gajian (8 Desember 2026)
- Server dan migrasi sudah ada di main (#94, #97, #98); ini bagian iOS-nya, tanpa perubahan backend. 115/115 tes lulus.
- Dicek di Simulator (data uji): Ringkasan, Anggaran, lembar Periode anggaran.
- Belum dicek: menyimpan pengaturan lewat sentuhan, Laporan dan widget dalam mode gajian, backend asli, iPhone fisik.

## Tahap H (sebagian): mode pelacakan (8 Desember 2026)
- Memakai `/preferences/tracking` dan `src/lib/tracking.ts` dari #99; tanpa perubahan backend. 120/120 tes lulus.
- Dicek di Simulator (data uji): urutan Ringkasan, menu Rencana, layar Mode pelacakan.
- Belum dicek: mengubah pilihan lewat sentuhan, mengurutkan dengan Edit, backend asli.
- Belum ada di server: aturan transaksi, tag, pecah transaksi.

## Ubah/hapus offline (8 Desember 2026)
Antrean ubah/hapus dengan deteksi bentrok. 126 tes iOS lolos; alur ubah offline → bentrok → kirim dicek di Simulator
dengan server tiruan. Belum diuji dengan backend asli maupun iPhone fisik.

## Tes kontrak backend lokal (8 Desember 2026)
Model dan antrean iOS dijalankan terhadap backend `main` (skema 0031) di database kosong: 2 tes lolos, tidak ada
ketidakcocokan pada alur yang dicakup.

## Bahasa Inggris (8 Desember 2026)
- String Catalog + pilihan bahasa di aplikasi. 130 tes (2 tes backend lokal dilewati), 0 gagal.
- Dicek di Simulator (data uji): buka pertama tetap Indonesia; dalam bahasa Inggris, Ringkasan, bilah tab, tanggal,
  dan Lainnya tampil Inggris.
- Belum dicek: layar lain dalam bahasa Inggris, mengganti bahasa lewat sentuhan, terjemahan galat dari server asli,
  iPhone fisik.

## Masuk, daftar, Ringkasan baru (8 Desember 2026)
- 133 tes (2 dilewati), 0 gagal. Simulator + backend lokal: daftar akun → Ringkasan, tombol "Uang keluar".
- Belum diuji: masuk dengan Google sungguhan (butuh client ID iOS), mode gelap, bahasa Inggris pada layar baru, iPhone fisik.
