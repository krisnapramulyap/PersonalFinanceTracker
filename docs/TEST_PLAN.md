# Rencana tes
Perintah: `npm run test:unit`, `bash db/tests/run_local.sh`, `e2e/tahapN.cjs` (CI), `npm run typecheck`.

## Pemetaan fixture WEB_MASTER_PROMPT §9 → tes (hanya yang benar-benar ada)
| Fixture | Tes | Catatan |
|---|---|---|
| Direct Pocket: saldo & pocket turun sekali | tahap10 "direct: …"; tahap34 (angka spesifikasi 10jt/2jt/150rb) | |
| Manual / unallocated + validasi | tahap10; tahap34 (10jt, 500rb, unallocated 1,5jt) | |
| Pindah Pocket: total tetap; independen antar rekening | tahap10 "pindah alokasi…", "Mandiri punya alokasi sendiri" | |
| Overallocated dipertahankan & ditandai | tahap10 "overallocated: saldo pocket tidak diubah diam-diam" | |
| CC beli: tagihan naik, saldo bank tetap | tahap10 "transaksi CC menambah tagihan", "penyisihan bukan pembayaran" | |
| Reservasi dari Pocket/unallocated, batal/lepas | tahap10 "penyisihan …", "lepas penyisihan…"; tahap34 "batal reservasi…" | |
| Bayar CC lintas bank, tanpa pengurangan ganda | tahap10 "bayar CC dari Mandiri…"; tahap34 parsial 2,5jt dari 3jt + overpayment | statement (tagihan per siklus): belum ada tes |
| Transfer: aset tetap sebelum biaya | `financial_rules.sql` "transfer: …" | |
| Investasi bukan pengeluaran | tahap24/25, e2e tahap45 | |
| Refund | tahap28 | |
| Utang/piutang | financial_rules.sql, tahap3 | |
| Edit/hapus merekonsiliasi | tahap10 "hapus transaksi…", "ubah nominal…" | |
| Duplikat email | tahap29, unit `bank-email`/`gmail-message` | |
| Duplikat offline / `client_ref` | tahap22, e2e tahap38/55 | konkurensi Web+iOS paralel: **belum ada tes** |
| Isolasi pengguna (RLS) | tahap12/27/29/30/33 | Space granular: belum ada |
| Periode gajian/bulan pendek/kabisat, jatah harian, rollover | `financial-period.test.ts` (9), `db/tests/tahap35.sql`, `e2e/tahap61.cjs` | + `periods.test.ts`, `e2e/tahap62.cjs` (Dashboard/Transaksi/Laporan); `e2e/tahap63.cjs` (insight); jawaban Gemini nyata belum diuji |
| OpenAPI sesuai rute | `src/lib/openapi.test.ts` | validasi badan respons terhadap skema: belum |
| Mode pelacakan, kurs, restore tanpa duplikat | — | **belum ada tes** |

Hasil yang saya jalankan sendiri pada sesi ini: unit 210+8 lulus, typecheck bersih; tes DB: dijalankan lokal, keluaran akhir (tahap33) OK tetapi ringkasan kegagalan tidak saya baca; hasil resmi = CI. Uji perangkat nyata, pembaca layar, Gemini nyata menunggu pengguna.
