# Aturan keuangan (Web — sumber kebenaran bersama iOS)
Basis kas. Uang `numeric(18,2)`; saldo diturunkan dari transaksi. Server menentukan nilai akhir; klien hanya pratinjau.
Aturan inti (transfer, Pocket, kartu kredit, utang, investasi, refund) mengikuti WEB_MASTER_PROMPT §5 dan CLAUDE.md; rujukan iOS: `docs/ios/FINANCIAL_RULES.md`.

## Periode keuangan (`src/lib/financial-period.ts`, diuji `financial-period.test.ts`)
Bekerja pada tanggal kalender `YYYY-MM-DD` menurut zona waktu pengguna (default Asia/Jakarta), tidak bergantung zona perangkat.
- `month`: tgl 1 – akhir bulan. `week`: Senin–Minggu. `custom`: mulai + N hari, berulang.
- `payday` (hari H): periode mulai tgl H; bulan lebih pendek memakai hari terakhir bulan itu (H=31 → 28/29 Feb, 30 Apr). Berakhir sehari sebelum awal periode berikutnya. Contoh H=25: 25 Nov – 24 Des. Lintas tahun ditangani.
- Batas inklusif; periode berurutan tanpa celah/tumpang tindih (diuji 800 hari).

## Jatah harian
`jatah = floor((anggaran − terpakai) ÷ sisa hari, ke sen)`; sisa hari **inklusif hari ini** (hari terakhir = 1); sisa ≤ 0 atau di luar periode → 0 (tak pernah negatif). `terpakai` hanya pengeluaran konsumsi (view `pl_entries`): bukan transfer, perpindahan Pocket, pembayaran kartu, atau pembelian investasi.

## Rollover
`carry = max(0, anggaran_lalu − terpakai_lalu)` bila diaktifkan; kelebihan belanja tidak dibawa; carry hanya menambah batas periode berikutnya, bukan kas.

## Status penerapan
Fungsi di atas sudah ada dan teruji, **belum tersambung** ke `budget_progress`/dasbor/laporan (masih bulan kalender). Menyambungkannya butuh preferensi periode per pengguna (kolom/tabel baru → migrasi, perlu persetujuan) dan perubahan fungsi SQL.
