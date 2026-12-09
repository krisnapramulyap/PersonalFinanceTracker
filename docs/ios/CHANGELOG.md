# Catatan perubahan iOS

## Belum dirilis
Tidak ada versi yang pernah dikirim ke TestFlight atau App Store.

### 9 Desember 2026 — pintasan screenshot siap pasang
- Catat otomatis: bagian "Dari bukti di layar" punya tombol Pasang pintasan; Ketuk Belakang tetap diatur pengguna di Pengaturan.

### 9 Desember 2026 — tombol Pasang pintasan
- Catat otomatis: satu tombol membuka pintasan siap pasang (pemicu notifikasi + "Catat dari notifikasi") lewat tautan iCloud milik pemasang aplikasi.

### 9 Desember 2026 — catat otomatis, aturan, pengingat harian
- Tindakan Pintasan "Catat dari notifikasi": notifikasi bernominal rupiah masuk Kotak masuk sebagai draf; pesan berkode OTP tidak dikirim.
- Tindakan Pintasan "Catat dari screenshot" (untuk Ketuk Belakang): gambar dibuka sebagai draf struk.
- Aturan otomatis bisa dikelola di iOS; sarannya mengisi draf Kotak masuk.
- Pengingat mencatat tiap pukul 20.00. Tanpa perubahan server atau database.
- Belum diuji di iPhone: pemicu notifikasi Pintasan, Ketuk Belakang, dan tampilan layar baru.

### 8 Desember 2026 — tambah investasi per jenis
- Emas: pilihan harga dunia atau buyback per merek (Antam, Galeri 24, UBS, dll.). Harga merek aktif setelah server (PR #112) digabung dan `EMAS_API_KEY` dipasang.
- "Investasi apa?": emas, reksa dana, saham, deposito, SBN, kripto, lainnya; papan angka berkalkulator dan "Dimiliki sejak".
- Emas (harga dunia per gram, bukan buyback merek) dan 12 koin kripto memakai harga otomatis Frankfurter.
  Saham BEI otomatis lewat server (IDX Edge; perlu PR server dan `IDX_API_KEY`). Reksa dana dan SBN dinilai manual;
  sambungan Bibit tidak ada.
- Deposito dan SBN: tenor, bunga, dan jatuh tempo disimpan di catatan aset. Belum ada pengingat atau kupon otomatis
  (perlu perubahan database).
- Rekening "Investasi" dibuat otomatis bila belum ada. Uang hanya berpindah bila sumber dana dipilih (transfer, bukan pengeluaran).

### 8 Desember 2026 — layar masuk, daftar, dan Ringkasan baru
- Layar masuk dan daftar baru, sama dengan web; daftar akun kini bisa dari aplikasi (aturan sama dengan web).
- "Masuk dengan Google" langsung ke Google, tampil bila server memberi client ID iOS; sebelum itu pilihan masuk lewat web tetap ada.
- Ringkasan: kartu saldo likuid hijau dengan pemasukan, pengeluaran, dan tombol catat cepat.

### 8 Desember 2026 — bahasa Inggris
- Aplikasi bisa dipakai dalam bahasa Inggris: Lainnya → Bahasa, berlaku setelah aplikasi dibuka ulang.
  Bawaannya tetap Indonesia, apa pun bahasa iPhone. Nominal tetap berformat rupiah.
- Pesan galat dari server diminta dalam bahasa yang dipilih.
- Masih Indonesia saja: widget, menu Bagikan, frasa Siri, dan pesan dari pembaca kalimat bawaan web.

### 8 Desember 2026 — ubah/hapus saat offline
- Pemasukan dan pengeluaran bisa diubah atau dihapus tanpa koneksi; dikirim saat tersambung lagi.
- Bila data sudah berubah di web atau perangkat lain, perubahan ditahan dan pengguna yang memutuskan.

### 8 Desember 2026 — mode pelacakan
- Mode Ringkas/Standar/Lengkap, pilihan menu, serta urutan dan tampilan bagian Ringkasan; tersinkron dengan web.
- Hanya mengatur tampilan; data tidak dihapus. Saldo likuid selalu tampil.

### 8 Desember 2026 — periode gajian
- Anggaran: periode gajian, sisa dibawa ke periode berikutnya, jatah harian, dan layar pengaturannya.
- Ringkasan, Laporan, dan widget mengikuti periode gajian; aturannya sama dengan web (dipakai ulang di perangkat).

### 8 Desember 2026 — impor, cadangan, wawasan
- Impor mutasi CSV/Excel: pemetaan kolom, penanda duplikat, diperiksa dulu sebelum disimpan, bisa dibatalkan dari riwayat.
- Cadangan JSON (memulihkan tetap di web), ekspor laporan Excel di samping CSV, layar Wawasan.

### 8 Desember 2026 — widget ringkasan
- Widget saldo likuid dan pengeluaran bulan ini. Mati bawaan; dinyalakan di Lainnya.
- Angka dibuang saat keluar, ganti ruang, saldo disembunyikan, atau dimatikan.

### 8 Desember 2026 — menu Bagikan
- Gambar atau teks bisa dibagikan ke Smart Finance; dibuka sebagai draf yang harus diperiksa.
- Ekstensi hanya menitipkan berkas di App Group: tanpa jaringan, tanpa kredensial. Dihapus setelah ditutup atau saat keluar.

### 8 Desember 2026 — widget dan tautan
- Widget "Tambah cepat" (kecil dan sedang). Tidak menampilkan atau menyimpan data keuangan.
- Tautan `smartfinancetracker://open/{expense,income,sentence,receipt,dashboard}` hanya membuka layar.
- iPad (iPadOS 18+) memakai bilah samping.

### 8 Desember 2026 — sinkronisasi
- Salinan lokal lewat `GET /sync`: riwayat dan pencarian tetap jalan saat offline.
- Antrean dikirim saat jaringan pulih dan hanya ke ruang tempat dicatat.
- Lainnya → Sinkronkan sekarang.

### 8 Desember 2026 — transaksi, kategori, rekening
- "Catat lagi" untuk pemasukan/pengeluaran biasa (diperiksa dulu sebelum disimpan).
- Subkategori satu tingkat: tampil bertingkat, bisa dibuat dan dipindahkan.
- Riwayat penyesuaian saldo di detail rekening.

### 8 Desember 2026 — kelola ruang
- Buat ruang Bersama/Bisnis, terima atau tolak undangan, undang lewat email, atur izin per bagian, ganti nama,
  hapus ruang (ketik nama), keluar dari ruang.

### 8 Desember 2026 — fondasi V2.0
- Masuk lewat web (OAuth 2.0 + PKCE), termasuk Google; tombol muncul hanya bila server mendukung.
- Tautan lupa kata sandi.
- Permintaan baca dicoba ulang sekali saat koneksi terputus; pesan galat jaringan berbahasa Indonesia.
- Pilihan tampilan (sistem/terang/gelap), sembunyikan saldo, haptik saat data tersimpan.
- Dokumen Phase 0 V2.0.

### Sebelumnya
- Rekening, transaksi, transfer, kategori, lampiran, refund (#80 dan sebelumnya).
- Pocket, kartu kredit, perencanaan, laporan, input pintar, Gemini BYOK, kotak masuk bank (s.d. #81).
- Investasi (#82).
- Antrean offline, Pintasan, pengingat jatuh tempo, privacy manifest (#83).
