# Roadmap (mengikuti master prompt terbaru: Web/PWA lengkap + kesiapan iOS)

Status: ✅ selesai · 🔄 berjalan · ⏳ belum

| Fase | Isi | Status |
|---|---|---|
| 0 | Audit aplikasi existing | ✅ |
| 1 | Merek, sistem desain, token, ikon | ✅ |
| 2 | Fondasi backend: Bearer/`/api/v1`, sinkronisasi inkremental, kekayaan bersih | ✅ |
| 3 | Redesign Web/PWA seluruh halaman | ✅ Dashboard, navigasi mobile, Rekening (+detail/Pocket), Transaksi, Anggaran, Tabungan, Utang/Piutang, Tagihan, Langganan, Laporan, Kartu Kredit (`/kartu-kredit`), Kotak masuk, Pengaturan (dikelompokkan: Tampilan, Data & ruang, Akun & keamanan, Keamanan aplikasi, Notifikasi), auth, dan tur pengenalan 9 langkah |
| 4 | Modul keuangan inti (kartu kredit & reservasi sebagai entitas, refund, penyesuaian saldo, subkategori) | ✅ Sudah: data kartu kredit (0021), **refund** (0024: pemasukan kas ditautkan ke pengeluaran asal; laporan/anggaran/ringkasan netto lewat view `pl_entries`; bukan pemasukan; total ≤ nominal asal), penyesuaian saldo (koreksi saldo awal) + **riwayat penyesuaian bertanggal** (0027, pemicu otomatis; hanya catatan audit), **subkategori satu tingkat** (0028, `categories.parent_id`; laporan tetap per kategori yang dipilih transaksi) |
| 5 | Gemini BYOK: halaman Pengaturan AI, kunci sesi/terenkripsi, tanpa kunci developer bersama | ✅ BYOK murni (fallback `GEMINI_API_KEY` server dihapus) |
| 6 | Input cerdas: teks, OCR, suara, draf + dampak keuangan | ✅ Pratinjau dampak saldo, peringatan saldo negatif, deteksi duplikat (menahan simpan sampai dikonfirmasi) |
| 7 | AI Financial Analyst (tool terkontrol, bukan SQL bebas) | ✅ 4 alat baca-saja (daftar putih, parameter dijepit), sumber data ditampilkan; belum diuji dengan kunci Gemini sungguhan |
| 8 | Investasi (portofolio, transaksi, harga, impor) | ✅ (migrasi 0019 + 0020): rekening Investasi, posisi, transaksi beli/jual/dividen (modal rata-rata, untung terealisasi), harga manual berriwayat, kas terkait lewat transfer/pemasukan, impor CSV broker, sinkron + cadangan. Harga otomatis dari pasar belum ada (butuh penyedia data + kunci) |
| 9 | Integrasi email bank (Gmail, Inbox transaksi tertunda) | ✅ Gmail baca-saja (scope `gmail.readonly`, token terenkripsi, migrasi 0029, sinkron 14 hari, draf idempoten) + tempel manual. Microsoft Outlook **dibatalkan** (keputusan pengguna) |
| 10 | PWA & offline: service worker, IndexedDB, antrean operasi, konflik | 🔄 Sudah: antrean offline untuk pencatatan, **ubah & hapus transaksi saat offline** (kontrol versi `if_version`, ubah berulang digabung), deteksi konflik 409/404 saat sinkron, layar penyelesaian konflik (pakai versi saya / versi server), cuplikan baca-saja. Belum: antrean offline untuk modul lain (anggaran, rekening, dll.), cache baca penuh |
| 11 | Kesiapan iOS: kontrak API, OIDC-PKCE, `if_version`, daftar sesi, token desain, `IOS_INTEGRATION_GUIDE` | 🔄 Sudah: spesifikasi OpenAPI 3.1 (`docs/openapi.json`, sinkron dijaga tes), token desain + tes, pemetaan SF Symbols + tes, ikon master 1024, panduan integrasi. Sudah juga: refresh token berotasi, `if_version`, daftar/cabut sesi perangkat, **OAuth Authorization Code + PKCE** (0026, `/oauth/authorize`, `/api/oauth/token`). Belum: skema respons rinci per endpoint, Sign in with Apple |
| 12 | QA & rilis: regresi keuangan, visual, aksesibilitas, keamanan, performa | ✅ untuk yang dapat diotomasi (lihat `docs/QA_REPORT.md`: regresi keuangan, RLS/isolasi, axe 21 halaman terang+gelap, performa 50.000 transaksi). ⏳ Uji di perangkat nyata/screen reader/Gemini nyata menunggu pengguna |

Aturan lintas fase: tanpa migrasi produksi atau deploy produksi tanpa persetujuan; tanpa bangun ulang; fitur AI selalu opsional dengan fallback manual.

## Catatan Phase 10 (PWA/offline)
- Selesai: SW v4, precache halaman offline + asetnya, retry antrean terbatas, **cuplikan baca-saja** (saldo/kekayaan bersih, pemasukan/pengeluaran bulan berjalan, transaksi terakhir) di layar offline, bercap waktu, di IndexedDB per ruang dan dihapus saat keluar. Tidak ada halaman/API keuangan di Cache Storage SW.
- Selesai (SW v5): **prompt pembaruan** (versi baru menunggu, toast "Muat ulang"), **Background Sync** (tag `sft-flush`, Chromium; browser lain memakai event online/timer), suntingan offline & konflik `if_version`.
- Belum: halaman aplikasi penuh saat offline (navigasi offline selalu ke layar cuplikan).

## Catatan Phase 5 (Gemini BYOK)
- Selesai: **mode sesi**: halaman Pengaturan → AI & Kecerdasan (`/pengaturan/ai`): kunci milik pengguna di sessionStorage tab (bukan localStorage), uji koneksi + pilih model, status (belum dikonfigurasi/aktif/tidak valid/kuota/model/gagal), matikan/hapus, info privasi dan biaya. Header `x-ai-key`/`x-ai-model` hanya ke `/api/ai/*` dan diteruskan ke Google tanpa disimpan/dicatat/dipantulkan. Dihapus saat keluar.
- Opsional "ingat kunci di server": terenkripsi AES-256-GCM per pengguna (`AI_KEY_VAULT_SECRET`, migrasi 0022, `/api/ai/key`); urutan kunci: header sesi > kunci tersimpan > `GEMINI_API_KEY`.
- Masih memakai `GEMINI_API_KEY` server bila pengguna tidak punya kunci sendiri (perilaku lama) — belum dihapus agar fitur yang ada tidak putus; keputusan menghapusnya di tangan pengguna.
- Belum: mode "ingat kunci" terenkripsi di server (butuh migrasi + rahasia enkripsi + persetujuan eksplisit), arsitektur provider (AIProvider/GeminiProvider), keluaran terstruktur dengan validasi skema di semua jalur, pelacak penggunaan.
