# Roadmap (mengikuti master prompt terbaru: Web/PWA lengkap + kesiapan iOS)

Status: ✅ selesai · 🔄 berjalan · ⏳ belum

| Fase | Isi | Status |
|---|---|---|
| 0 | Audit aplikasi existing | ✅ |
| 1 | Merek, sistem desain, token, ikon | ✅ |
| 2 | Fondasi backend: Bearer/`/api/v1`, sinkronisasi inkremental, kekayaan bersih | ✅ |
| 3 | Redesign Web/PWA seluruh halaman | 🔄 Dashboard, navigasi mobile, Rekening (+detail/Pocket), Transaksi, Anggaran, Tabungan, Utang/Piutang, Tagihan, Langganan, Laporan selesai. Sisa: Pengaturan, kartu kredit sebagai halaman sendiri, auth, onboarding |
| 4 | Modul keuangan inti (kartu kredit & reservasi sebagai entitas, refund, penyesuaian saldo, subkategori) | ⏳ (sebagian sudah ada: akun, Pocket, anggaran, tabungan, utang, tagihan) |
| 5 | Gemini BYOK: halaman Pengaturan AI, kunci sesi/terenkripsi dengan persetujuan, arsitektur provider | ⏳ — butuh migrasi (persetujuan) |
| 6 | Input cerdas: teks, OCR, suara, draf + dampak keuangan | ⏳ (parser/OCR/suara dasar sudah ada) |
| 7 | AI Financial Analyst (tool terkontrol, bukan SQL bebas) | ⏳ |
| 8 | Investasi (portofolio, transaksi, harga, impor) | ⏳ — butuh migrasi |
| 9 | Integrasi email bank (Gmail/Microsoft Graph, Inbox transaksi tertunda) | ⏳ — butuh OAuth |
| 10 | PWA & offline: service worker, IndexedDB, antrean operasi, konflik | ⏳ |
| 11 | Kesiapan iOS: kontrak API, OIDC-PKCE, `if_version`, daftar sesi, token desain, `IOS_INTEGRATION_GUIDE` | 🔄 Sudah: token desain + tes, pemetaan SF Symbols + tes, ikon master 1024, panduan integrasi. Belum: OpenAPI, OIDC-PKCE, refresh token, `if_version`, daftar sesi (butuh migrasi) |
| 12 | QA & rilis: regresi keuangan, visual, aksesibilitas, keamanan, performa | ⏳ |

Aturan lintas fase: tanpa migrasi produksi atau deploy produksi tanpa persetujuan; tanpa bangun ulang; fitur AI selalu opsional dengan fallback manual.
