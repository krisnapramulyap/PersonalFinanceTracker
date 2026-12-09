# Changelog
## Belum dirilis
- Web: daftar rekening tanpa baris "Belum ada Pocket" berulang (baris alokasi hanya bila ada Pocket); tombol unduh Laporan sebaris (Excel, CSV, PDF). Tes: tahap5, tahap10, tahap27 (e2e).
- Web: halaman Investasi memperbarui harga otomatis sekali saat dibuka bila ada aset berkode yang belum diperbarui hari ini (diam-diam; IDX tetap dibatasi 10 menit oleh server).
- Web: tampilan lebih bersih (Investasi: header tidak terpotong, panduan dilipat, meta baris maks. 2 baris); tombol bantu nominal 0 / 00 / 000 / hapus di form transaksi, AmountField, dan Kotak masuk; form investasi memakai pemilih "Sumber harga" (emas dunia, emas per merek, kripto, saham BEI, kode lain, isi sendiri) tanpa kode mentah, sama seperti iPhone; mode gelap memakai abu netral (variabel CSS `--slate-*`, skala terang tetap sumber token iOS). Tes: price-source.test.ts, tahap69, tahap73 (e2e).
- Penghemat kuota IDX: `POST /api/investments/refresh` melewati saham yang disinkronkan <10 menit lalu (`throttled`). Tes: tahap71.
- Migrasi 0034: log aktivitas ruang bersama (`workspace_activity`, `GET /api/workspace-activity`, panel di Pengaturan → Ruang). Tes: tahap39 (SQL), tahap68 (e2e).
- Tagihan kartu kredit per siklus (`/api/accounts/{id}/statements`, riwayat di detail rekening kartu), diturunkan dari transaksi tanpa migrasi. Tes: card-cycle.test.ts, tahap67 (e2e).
- Migrasi 0035 (juga): harga buyback emas per merek dari Emas API ID (`external_symbol` = `GLD…`, sumber `emas`, butuh `EMAS_API_KEY`, hasil disimpan 24 jam). Tes: market-data.test.ts, tahap40 (SQL), tahap72 (e2e dengan server tiruan).
- Migrasi 0035: harga saham BEI otomatis dari IDX Edge (`external_symbol` = `IDX`+kode, sumber `idx`, butuh `IDX_API_KEY`; tanpa kunci tetap manual). Tes: market-data.test.ts, tahap40 (SQL), tahap71 (e2e dengan server tiruan).
- Migrasi 0033: aturan transaksi (`/api/rules`, `/api/rules/test`, halaman Pengaturan → Aturan transaksi); saran muncul di draf Kotak masuk; izin mengikuti bagian "categories"; ikut cadangan. Tes: rules.test.ts, tahap38 (SQL), tahap66 (e2e).
- Migrasi 0032: harga aset otomatis dari Frankfurter (`POST /api/investments/refresh`, `external_symbol`, `price_divisor`, sumber harga, alokasi portofolio, porsi kekayaan bersih); ikut cadangan. Tes: market-data.test.ts, tahap37 (SQL), tahap65 (e2e dengan server FX tiruan).
- Anggaran (mode gajian) membuka periode yang sedang berjalan; proyeksi mengikuti panjang periode. Tes: periods.test.ts, e2e tahap61.
- API: header `x-request-id` di semua `/api/*`; badan galat memuat `requestId` (aditif).
- Docs: `openapi.yaml` (dihasilkan dari rute), PROJECT_AUDIT, FEATURE_PARITY_MATRIX, SECURITY, TEST_PLAN, WEB_MASTER_PROMPT.
- Pustaka `financial-period` (periode gajian/minggu/kustom, jatah harian, rollover) + 8 tes; FINANCIAL_RULES.md; pemetaan fixture di TEST_PLAN.md.
- Migrasi 0030: periode anggaran gajian + rollover (`/api/budgets/period`, `budget_progress_window`), UI di Anggaran, ikut cadangan. Tes: tahap35 (SQL), tahap61 (e2e).
- Periode gajian kini dipakai Dashboard, Transaksi, Laporan, dan cuplikan offline (`usePeriodCfg`, `financialRange`); tes: periods.test.ts, e2e tahap62.
- Insight dan konteks Asisten AI memakai periode keuangan pengguna (`budget-period.ts`, `insights-data.ts`); e2e tahap63.
- Migrasi 0031: mode pelacakan, modul manual, tata letak dasbor (`/api/preferences/tracking`, halaman Pengaturan → Mode pelacakan & dasbor); ikut cadangan. Tes: tracking.test.ts, tahap36 (SQL), tahap64 (e2e).
