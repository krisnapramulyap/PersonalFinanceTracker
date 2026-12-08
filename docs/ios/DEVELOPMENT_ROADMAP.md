# Roadmap iOS & Checklist

Tiap phase selesai bila: build `xcodebuild` lulus, tes lulus, dicek di Simulator (NFC: perangkat fisik),
dokumen diperbarui, dan di-commit.

## Phase 0 — Audit
- [x] Audit proyek, API, skema, aturan keuangan
- [x] Dokumen & rencana
- [x] Persetujuan Anda (K1–K4 sesuai rekomendasi)

## Phase 1 — Fondasi, desain, masuk
- [x] Gabungkan `main` ke `feat/ios-app`
- [x] Refresh token + `device_name`, daftar/cabut sesi (T1)
- [x] Struktur folder App/Core/Domain/Features (`Data/` dibuat saat repository pertama di Phase 2)
- [x] Design system dasar (warna terang/gelap, komponen bersama; tipografi memakai gaya sistem)
- [x] 5 tab + tambah cepat
- [x] Kunci Face ID opsional
- [x] Target XCTest

Ditunda dari Phase 1: daftar/lupa sandi, login Google & Apple native (butuh tambahan server dan kredensial).

## Phase 2 — Keuangan inti
- [x] Ringkasan, kekayaan bersih
- [x] Rekening (tambah/ubah/nonaktif, penyesuaian saldo)
- [x] Transaksi: filter, ubah dengan `if_version`, hapus, refund, lampiran
- [x] Transfer + biaya admin
- [x] Kategori

Batasan Phase 2: lampiran hanya foto dan hanya ditambahkan saat transaksi dibuat; PDF dibuka di web; refund diubah
dengan hapus lalu catat ulang; ikon/warna rekening dan kategori belum bisa diubah.

## Phase 3 — Pocket & kartu kredit
- [x] Pocket, pindah dana, jadwal, 3 metode alokasi
- [x] Detail kartu, penyisihan opsional, pembayaran
- [x] Pemetaan 17 skenario uji ([FINANCIAL_RULES](FINANCIAL_RULES.md))

Tidak ada di Phase 3 karena server belum mendukung (perlu migrasi/persetujuan): penerbit & 4 digit akhir kartu,
transaksi pending/posted, periode tagihan, cicilan kartu, ubah penyisihan (lepas lalu buat ulang), Pocket cadangan kartu
(keputusan K1), satu belanja dibiayai beberapa Pocket, matikan Pocket per rekening.
Belum dibuat di iOS walau server mendukung: ikon/warna Pocket, atur banyak saldo Pocket sekaligus, Pocket arsip,
iuran/bunga/status/catatan kartu (nilai lama tetap dipertahankan saat menyimpan).

## Phase 4 — Perencanaan
- [x] Anggaran, tabungan, utang/piutang, tagihan, langganan, laporan, pengingat (diuji dengan server tiruan)

Belum dibuat di iOS: ubah nama/nominal target tabungan, ubah data utang/piutang (server sudah mendukung);
jenis, catatan, dan hari pengingat tagihan tidak bisa diubah; pengingat hanya daftar di dalam aplikasi
(notifikasi perangkat di Phase 9); ekspor hanya CSV; wawasan (insights) dari server belum ditampilkan.

## Phase 5 — Input pintar & BYOK
- [x] Suara (Speech), struk (Vision/VisionKit), teks, selalu dikonfirmasi (suara & kamera belum diuji)
- [x] Kunci Gemini: mode perangkat & tersinkron (belum diuji dengan Gemini asli)
- [x] Asisten keuangan dan pilihan privasi (AI mati/hidup, kirim foto)

Belum dibuat: foto struk tidak dilampirkan ke transaksi; draf tidak menawarkan alokasi Pocket/penyisihan kartu (sama
seperti web); pencatat pemakaian AI, penyeragaman nama merchant, deteksi anomali, dan perkiraan belum ada; model hanya
bisa dipilih pada mode perangkat. Kunci di perangkat dihapus saat keluar atau sesi berakhir. Bila perangkat tidak
mendukung pengenalan suara Indonesia secara lokal, suara diproses di server Apple.

## Phase 6 — NFC
- [ ] Uji coba baca kartu di iPhone fisik → lanjut atau tetap manual (**ditunda**: belum ada perangkat fisik)

## Phase 7 — Email bank
- [x] Kotak masuk di iOS (tempel manual, periksa Gmail); sambung/putus Gmail di web (server dari `main`)
- [ ] Pengurai per bank (menunggu contoh email yang disamarkan), pemetaan lewat 4 digit akhir
- [ ] Uji dengan akun Gmail asli
- [ ] Aturan impor otomatis (opsional; setelah parser tervalidasi)

## Phase 8 — Investasi
- [x] Portofolio, alokasi, detail aset, beli/jual/dividen, harga manual dengan grafik, impor CSV (server yang sudah ada)
- [x] Riset sumber harga: Bibit dan Stockbit tidak punya API publik resmi; data BEI berlisensi berbayar. Harga tetap manual.
- [ ] Harga otomatis (butuh penyedia berlisensi, keputusan Anda)

## Phase 9 — Offline, widget, pintasan
- [x] Antrean transaksi offline (berkas terlindungi, per akun, idempoten), data baca tersimpan, status kirim
- [x] Pintasan/Siri (tambah pengeluaran/pemasukan, catat, pindai struk, ringkasan), pengingat jatuh tempo lokal, Face ID (Phase 1)
- [ ] WidgetKit, tata letak khusus iPad, deep link URL, pengingat anggaran/tabungan, push dari server
- Disengaja: berkas JSON, bukan SwiftData. Ubah/hapus transaksi tidak diantre (tetap kontrol versi server).

## Phase 10 — Pengerasan & rilis
- [x] Privacy manifest, tinjauan keamanan kode, daftar periksa rilis
- [x] Teks besar: nominal di Transaksi, Rekening, Kotak masuk tidak lagi terpecah
- [ ] Aksesibilitas layar lain & VoiceOver, performa, hapus akun, build Release, TestFlight
