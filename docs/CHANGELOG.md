# Changelog
## Belum dirilis
- Migrasi 0032: harga aset otomatis dari Frankfurter (`POST /api/investments/refresh`, `external_symbol`, `price_divisor`, sumber harga, alokasi portofolio, porsi kekayaan bersih); ikut cadangan. Tes: market-data.test.ts, tahap37 (SQL), tahap65 (e2e dengan server FX tiruan).
- Tampilan baru layar masuk/daftar (kepala hijau, formulir dalam kartu) dan dashboard (kartu kekayaan bersih hijau dengan tombol catat cepat). Angka tidak berubah.
- Masuk dengan Google dari aplikasi iOS tanpa halaman web: `POST /api/auth/google/native` (aktif bila `GOOGLE_IOS_CLIENT_ID` diisi). Tes: e2e tahap70.
- `POST /api/auth/register` menerima `no_session` untuk aplikasi.
- Anggaran (mode gajian) membuka periode yang sedang berjalan; proyeksi mengikuti panjang periode. Tes: periods.test.ts, e2e tahap61.
- API: header `x-request-id` di semua `/api/*`; badan galat memuat `requestId` (aditif).
- Docs: `openapi.yaml` (dihasilkan dari rute), PROJECT_AUDIT, FEATURE_PARITY_MATRIX, SECURITY, TEST_PLAN, WEB_MASTER_PROMPT.
- Pustaka `financial-period` (periode gajian/minggu/kustom, jatah harian, rollover) + 8 tes; FINANCIAL_RULES.md; pemetaan fixture di TEST_PLAN.md.
- Migrasi 0030: periode anggaran gajian + rollover (`/api/budgets/period`, `budget_progress_window`), UI di Anggaran, ikut cadangan. Tes: tahap35 (SQL), tahap61 (e2e).
- Periode gajian kini dipakai Dashboard, Transaksi, Laporan, dan cuplikan offline (`usePeriodCfg`, `financialRange`); tes: periods.test.ts, e2e tahap62.
- Insight dan konteks Asisten AI memakai periode keuangan pengguna (`budget-period.ts`, `insights-data.ts`); e2e tahap63.
- Migrasi 0031: mode pelacakan, modul manual, tata letak dasbor (`/api/preferences/tracking`, halaman Pengaturan → Mode pelacakan & dasbor); ikut cadangan. Tes: tracking.test.ts, tahap36 (SQL), tahap64 (e2e).
