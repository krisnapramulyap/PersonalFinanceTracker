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
- **Tersambung ke anggaran** (migrasi 0030): `profiles.period_mode` (`month`|`payday`), `payday_day`, `budget_rollover`. `GET /api/budgets?month=YYYY-MM` memakai `budget_progress_window()` bila mode gajian atau rollover aktif; selain itu fungsi lama (perilaku tidak berubah). Label bulan = bulan tempat periode dimulai (gajian 25, label 2025-11 → 25 Nov–24 Des). Respons menambah `period{mode,start,end,days,rollover}`, `daily{perDay,remaining,days}` (hanya bila hari ini dalam periode), dan per anggaran `carry` + `limit`.
- Pengaturan: `GET/PUT /api/budgets/period`; ikut cadangan/pemulihan.
- Mode anggaran yang didukung: bulan kalender dan gajian. Mingguan/kustom ada di pustaka tetapi **belum** dipakai anggaran (baris anggaran dikunci pada label bulan).
- **Tersambung juga** ke Dashboard, Transaksi, dan Laporan (chip "bulan ini" berubah jadi "Periode gajian"; Laporan: "bulan ini" dan "bulan lalu" mengikuti periode; cuplikan offline juga). Satu definisi: `financialRange()` di `src/lib/periods.ts` memakai `periodFor()`; rentang dihitung dari tanggal lokal perangkat.
- **Insight & Asisten AI** juga memakai periode pengguna: `collectInsightInput` (`src/server/insights-data.ts`) menghitung periode berjalan, sebelumnya, dan rata-rata 3 periode lalu; konteks AI memuat `periode_keuangan` dan perencana alat diberi rentang "bulan ini". Logika bersama di `src/server/budget-period.ts`. (Alat AI tetap menerima rentang tanggal eksplisit yang dipilih model; ketaatannya pada rentang itu bergantung pada model dan belum diuji dengan Gemini nyata.)
- Masih bulan kalender: pengingat, ringkasan harian push, tren "3 bulan" di Laporan, `cashflow_by_month` pada alat AI, dan filter minggu/tahun (memang kalender).

## Tagihan kartu kredit (statement)
- `GET /api/accounts/{id}/statements` menurunkan riwayat tagihan dari transaksi kartu; tidak ada saldo atau tagihan yang disimpan. Siklus: tanggal cetak = hari terakhir siklus (inklusif); siklus berikutnya mulai sehari sesudahnya. Hari 29–31 dijepit ke hari terakhir bulan pendek. Batas hari memakai zona waktu pengguna.
- Per siklus: saldo awal/akhir, pembelian (`expense`), pembayaran (`transfer_in`), selisih lain agar selalu rekonsiliasi (`awal + pembayaran + lain − pembelian = akhir`). Tagihan = utang di akhir siklus (`max(0, −saldo akhir)`).
- Jatuh tempo = tanggal jatuh tempo pertama sesudah tanggal cetak. `settled` = pembayaran sejak sesudah cetak hingga jatuh tempo ≥ tagihan; siklus berjalan belum berstatus.
- Hanya informasi: reservasi kartu bukan pengeluaran, pembayaran kartu tidak dihitung dua kali (tetap transfer), dan tidak ada pengaruh ke laporan/saldo. Belum ada: pembayaran minimum, bunga/denda, dan cicilan.
