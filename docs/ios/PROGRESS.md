# Progres

**Phase saat ini:** 0 (audit selesai, menunggu persetujuan).
**Phase berikutnya:** 1.

## Selesai
- Klien SwiftUI awal (masuk, dasbor, transaksi, entri, anggaran) — di-commit & push.
- Pemilih ruang — build lulus, di-commit lokal (belum di-push).
- Dokumen Phase 0.

## Belum
Lihat [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md).

## Hasil tes
- `bash ios/Tests/run.sh`: 16/16 terhadap server tiruan (bukan backend asli).
- Build Simulator: lulus; masuk ke produksi berhasil (dilaporkan pengguna).
- Tes web/database: tidak dijalankan di Mac ini.

## Masalah diketahui
T1–T9 di [PROJECT_AUDIT](PROJECT_AUDIT.md).

## Penghalang
Disk hampir penuh; NFC butuh iPhone fisik & (kemungkinan) akun developer berbayar.

## Kredensial
Belum ada yang dibutuhkan untuk Phase 1 kecuali Anda ingin login Google native.

## Keputusan Anda
| # | Pertanyaan | Rekomendasi |
|---|---|---|
| K1 | Cadangan kartu kredit: pertahankan penyisihan yang ada, atau ubah jadi Pocket khusus? | Pertahankan (tanpa migrasi, web tidak berubah) |
| K2 | Hapus pemakaian kunci Gemini developer sebagai cadangan? | iOS tidak memakainya; web diputuskan terpisah |
| K3 | Angka utama iOS: "saldo likuid" atau `total_balance` seperti web? | Saldo likuid dari data rekening, diberi label jelas |
| K4 | Mulai Phase 1 dengan urutan di roadmap? | Ya |
