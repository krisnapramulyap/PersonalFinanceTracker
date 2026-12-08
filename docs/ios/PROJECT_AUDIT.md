# Phase 0 — Audit Proyek (8 Desember 2026)

Dasar audit: `origin/main` @ `2bd08b5`. Kode iOS ada di `feat/ios-app`, bercabang dari `4666634`,
**20 PR di belakang `main`**. Audit ini membaca kode; tes web/database tidak dijalankan di Mac ini.

Dokumen lain: [IOS_ARCHITECTURE](IOS_ARCHITECTURE.md) · [API_INTEGRATION](API_INTEGRATION.md) · [DATABASE_SCHEMA](DATABASE_SCHEMA.md) ·
[FINANCIAL_RULES](FINANCIAL_RULES.md) · [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md) · [PROGRESS](PROGRESS.md)

## 1. Proyek yang ada

| Lapisan | Isi |
|---|---|
| Web/PWA | Next.js 15 + TypeScript + Tailwind, i18n Indonesia/Inggris, antrean offline |
| API | 96 path di `docs/openapi.json`; `/api/v1/*` = alias `/api/*` |
| Database | Postgres (Neon), 24 migrasi, RLS lewat role `app_user` |
| Deploy | Vercel; migrasi jalan saat build produksi, dilewati di preview |
| Tes | 33 berkas tes unit, tes SQL + e2e di CI |
| iOS (cabang) | SwiftUI: masuk, dasbor, transaksi, entri, anggaran, pilih ruang |

Sudah ada di server: rekening, transaksi, transfer + biaya admin, Pocket (termasuk jadwal), penyisihan kartu kredit,
anggaran, tabungan, utang/piutang, tagihan, langganan, investasi, refund, laporan, impor CSV, ekspor, cadangan,
lampiran, pengingat, ruang bersama/bisnis, sinkronisasi inkremental, brankas kunci Gemini.

Belum ada: split transaksi, tag, subkategori, tagihan kartu per periode & cicilan, status pending/posted,
multi-mata-uang, impor email bank, NFC, harga pasar otomatis, Sign in with Apple, hapus akun, audit log.

Mesin ini: Xcode 26.5, Simulator iOS 26.5, RAM 8 GB, sisa disk ±2,5 GB, tanpa Postgres/`node_modules`.

## 2. Temuan yang harus ditangani

| # | Temuan | Dampak | Usulan |
|---|---|---|---|
| T1 | `POST /auth/token` kini memberi token akses **60 menit** + refresh token (60 hari, dirotasi). Aplikasi iOS mengabaikan `refresh_token`. | Dari kode: bila produksi sudah versi ini, aplikasi keluar sendiri setelah ±1 jam. Belum diuji. | Perbaiki pertama di Phase 1 |
| T2 | Cabang iOS tertinggal 20 PR | Model & dokumen bisa usang | Gabungkan `main` ke `feat/ios-app` |
| T3 | Data Anda disebut ada di "Ruang Bersama", aplikasi hanya menampilkan "Pribadi" | Belum terjelaskan; web dan API memakai fungsi yang sama | Perlu tangkapan layar daftar ruang di web beserta alamatnya |
| T4 | Server masih memakai `GEMINI_API_KEY` developer bila pengguna tak punya kunci | Bertentangan dengan aturan BYOK | Keputusan K2 |
| T5 | `total_balance` dasbor menjumlah **semua** tipe rekening (termasuk kartu kredit & modal investasi) | Berbeda dari "saldo likuid" di prompt | Keputusan K3 |
| T6 | `docs/IOS_INTEGRATION_GUIDE.md` dan ROADMAP di `main` saling bertentangan (token 30 hari vs 60 menit; "BYOK/investasi belum ada") | Menyesatkan | Pakai `API_INTEGRATION.md` + kode sebagai acuan |
| T7 | CI untuk commit refresh token tercatat gagal; run refund & offline sesudahnya lulus; run terbaru (a11y) masih berjalan saat audit | Run terbaru belum pasti hijau | Cek sebelum menggabungkan |
| T8 | Kata sandi akun produksi pernah ditempel di chat | Risiko akun | **Ganti kata sandi** |
| T9 | Sisa disk sangat kecil | Build/Simulator bisa gagal | Kosongkan ≥10 GB |

## 3. Kelayakan NFC e-money

- Core NFC tidak berjalan di Simulator: butuh iPhone fisik dan kartu fisik.
- Capability NFC Tag Reading kemungkinan besar butuh Apple Developer Program berbayar (laporan forum, belum dipastikan dari tabel resmi).
- Dukungan saldo Flazz / e-money / TapCash / Brizzi di iOS **belum terverifikasi**; tidak ditemukan dokumentasi publik dari penerbit.
- Rencana: Phase 6 diawali uji coba deteksi kartu (hanya baca). Jika saldo tak bisa dibaca secara resmi, fitur menjadi
  pencatatan saldo manual. Tidak ada penulisan kartu, top-up, emulasi bayar, atau pembobolan proteksi.
- Sumber: [forum Apple: Personal Team](https://developer.apple.com/forums/thread/824273), [capability yang didukung](https://developer.apple.com/support/app-capabilities/).

## 4. Kelayakan impor email bank

- Layak secara teknis lewat Gmail API (`gmail.readonly`), OAuth di server, hasil masuk **kotak tinjau** (tak pernah otomatis tersimpan).
- `gmail.readonly` adalah scope *restricted*: rilis publik butuh verifikasi Google, dan bila data diproses di server, asesmen keamanan.
- Mode *Testing*: maksimal 100 pengguna uji dan token berlaku ±7 hari. Cukup untuk pemakaian pribadi dengan login ulang mingguan.
- Parser per bank harus dibuat dari contoh email asli (disensor) milik Anda.
- Alternatif tanpa OAuth: impor CSV (sudah ada) atau berbagi teks email ke aplikasi.
- Sumber: [verifikasi restricted scope](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).

## 5. Kelayakan data investasi

Server sudah punya kepemilikan, transaksi beli/jual (harga rata-rata), riwayat harga manual, dan impor.
Harga otomatis belum ada. Penilaian awal (belum diverifikasi, perlu riset di Phase 8):

| Aset | Perkiraan | Catatan |
|---|---|---|
| Kripto | Paling mudah (API harga publik) | Cek syarat pakai |
| Saham IDX | Umumnya butuh penyedia berbayar | Hindari scraping |
| Reksa dana / emas | Belum diketahui ada API resmi gratis | Tetap manual |

Tidak ada eksekusi order dan tidak ada saran investasi.

## 6. Kredensial & izin yang akan dibutuhkan

| Kebutuhan | Untuk | Phase | Siapa menyiapkan |
|---|---|---|---|
| Apple ID (gratis) | Simulator | sekarang | ada |
| Apple Developer Program (berbayar) | NFC, Sign in with Apple, push, TestFlight, App Store | 6/10 | Anda |
| Database Neon terpisah untuk preview/uji | Menguji migrasi | 1+ | Anda |
| `AI_KEY_VAULT_SECRET` di Vercel | Kunci Gemini tersinkron | 5 | Anda (jangan ditempel di chat) |
| Kunci Gemini pribadi | Uji AI | 5 | Anda, diketik di aplikasi |
| Google Cloud OAuth (iOS + Gmail) | Login Google, email | 1/7 | Anda |
| API harga pasar | Investasi | 8 | belum dipilih |
| Izin perangkat: Face ID, kamera, mikrofon, pengenalan suara, notifikasi, NFC | Fitur terkait | 1–6 | diminta saat dipakai |
