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
## Aturan transaksi (rules engine)
- Aturan (`transaction_rules`) **hanya menyarankan** kategori, rekening, atau catatan pada draf Kotak masuk; hasilnya dihitung saat dibaca, tidak disimpan, dan pengguna tetap mengonfirmasi draf. Aturan tidak pernah mengubah transaksi tersimpan dan tidak menyentuh perhitungan saldo.
- Syarat (minimal satu): teks (mengandung, tanpa peduli huruf besar/kecil, pada merchant/deskripsi), jenis (expense/income), nominal minimum/maksimum (inklusif). Semua syarat yang diisi harus terpenuhi.
- Urutan: prioritas kecil lebih dulu; tiap bidang (kategori/rekening/catatan) diambil dari aturan cocok pertama yang mengaturnya. Aturan nonaktif diabaikan. Catatan yang disarankan menggantikan deskripsi draf.
- Belum ada: log eksekusi aturan, penerapan pada impor mutasi/transaksi manual, dan aksi lain (mis. tag). Dicatat sebagai sisa pekerjaan.
## Harga pasar otomatis (aset berkode)
- Sumber terbuka tanpa kunci: **Frankfurter** (`GET {FX_API_BASE}/v2/rates?base=SIMBOL&quotes=IDR`, bawaan `https://api.frankfurter.dev`; dapat di-host sendiri). Mencakup valas, emas (XAU per troy ounce), perak (XAG), dan kripto (mis. BTC); data harian, bukan harga bursa real-time.
- Aset diberi `external_symbol` (opsional) dan `price_divisor` (mis. 31,1034768 untuk emas per gram). Harga per unit = kurs ÷ pembagi, dibulatkan 4 desimal; disimpan di `investment_prices` dengan `source = 'frankfurter'` (harga manual bertanda `manual`). Satu harga per tanggal.
- Nilai pasar tetap diturunkan: unit × harga terbaru (trigger yang sama dengan harga manual). Untung/rugi belum terealisasi bukan pemasukan/pengeluaran; porsi portofolio dan porsi dari kekayaan bersih hanya tampilan, tidak menambah aset.
- Pembaruan hanya atas aksi pengguna (`POST /api/investments/refresh`). Bila sumber gagal, nilai terakhir bertahan dan galat dilaporkan; harga lebih dari 4 hari ditandai "basi".
- Saham BEI memakai kuota kunci milik pemasang aplikasi: aset berkode `IDX…` yang disinkronkan kurang dari 10 menit lalu dilewati tanpa memanggil sumber (respons `throttled`; ubah dengan `IDX_MIN_INTERVAL_SECONDS`, 0 = mati). Frankfurter dan emas (cache 24 jam) tidak dibatasi.
- **Saham BEI**: `external_symbol` = `IDX` + kode 4 huruf (mis. `IDXBBCA`), unit dalam lembar, `source = 'idx'`. Sumber: IDX Edge (`stock.arjum.com`, layanan pihak ketiga, bukan data resmi bursa), butuh `IDX_API_KEY` di server; kuota 1 per kode saham. Tanpa kunci atau saat gagal, nilai tetap manual.
- **Emas per merek**: `external_symbol` = `GLDANTAM`, `GLDGALERI`, `GLDUBS`, `GLDEMASKU`, `GLDWARIS`, `GLDKHALIM`, `GLDLOTUS`, atau `GLDSEMAR`; unit dalam gram, `source = 'emas'`, dinilai dengan harga **buyback** pecahan 1 gram (pecahan lain bisa berbeda). Sumber: Emas API ID (layanan pihak ketiga yang mengambil data situs merek), butuh `EMAS_API_KEY` di server; hasil disimpan 24 jam. `XAU` tetap tersedia sebagai harga emas dunia.
- Reksa dana/obligasi belum punya sumber: tetap manual atau impor CSV.

## Log aktivitas ruang
- `workspace_activity` mencatat siapa (`app_actor()`) menambah/mengubah/menghapus transaksi dan rekening, hanya pada ruang yang punya anggota aktif selain pemilik (ruang bersama; akun gabungan lama juga dihitung). Ruang pribadi tidak mencatat apa pun. Hanya ringkasan kecil disimpan (jenis, nominal, deskripsi/nama); perubahan yang tidak relevan (mis. catatan, urutan) tidak dicatat.
- Diisi trigger `security definer`; `app_user` hanya bisa membaca (RLS per pemilik data). Tidak memengaruhi saldo, laporan, atau logika keuangan, dan tidak ikut cadangan (data audit, bukan data keuangan).
- Peran ringkas Editor/Viewer dari izin per bagian dan undangan kedaluwarsa 14 hari sudah ada. Belum ada: peran admin, log untuk entitas lain (anggaran, tagihan, dst.).
