# Smart Finance Tracker

Aplikasi pencatatan keuangan pribadi (Next.js 15 + TypeScript + Tailwind), responsif dan bisa dipasang sebagai PWA.
**Frontend dan backend sepenuhnya di Vercel** (Next.js API routes + Vercel Cron) dengan database Postgres (Neon via Vercel Marketplace). Tidak memakai Supabase.

## Status

| Tahap | Isi | Status |
|---|---|---|
| 1 | Setup, UI, database + RLS, autentikasi, dashboard, PWA, antrean offline | **Selesai & diuji** |
| 2 | Riwayat transaksi, kategori, input suara/kalimat, input foto struk (OCR) | **Selesai & diuji** (lihat batasan) |
| 3 | Rekening, transfer, utang-piutang, tagihan/cicilan, langganan (+ pencatatan otomatis via cron) | **Selesai & diuji** (DB + browser; cron diuji lewat fungsi SQL, belum di Vercel sungguhan) |
| 4 | Anggaran per kategori, target tabungan, AI analyst (analisis otomatis + tanya-jawab opsional) | **Selesai & diuji** (tanya-jawab Gemini belum diuji dengan kunci sungguhan) |
| 5 | Import mutasi (CSV/XLSX), laporan, ekspor Excel/CSV/PDF, backup/restore | **Selesai & diuji** (unit + browser terhadap build produksi; belum di Vercel sungguhan) |
| 6 | Pengingat/notifikasi, header keamanan, regresi menyeluruh | **Selesai & diuji** (lihat batasan) |
| 8 | Dwibahasa Indonesia / Inggris | **Selesai & diuji** (lihat bagian Bahasa) |
| 10 | Pocket multi-rekening, metode alokasi fleksibel, penyisihan kartu kredit | **Selesai & diuji** (SQL, unit, browser; lihat bagian Pocket) |
| 9 | Notifikasi push (Web Push) | **Selesai & diuji** (pengiriman ke layanan push sungguhan belum diuji; lihat bagian Notifikasi) |

## Arsitektur

- `src/app/api/*` — API (Node runtime). Setiap request berjalan dalam **satu transaksi DB** sebagai role `app_user` dengan `app.user_id` terisi, sehingga **Row Level Security** tetap menjamin data antar pengguna terpisah.
- Autentikasi sendiri: kata sandi di-hash scrypt, sesi = token acak di cookie httpOnly (hanya hash SHA-256-nya disimpan), pembatasan percobaan login di DB, proteksi CSRF berbasis origin.
- Logika keuangan penting ada di fungsi SQL (`create_transfer`, `create_debt`, `pay_debt`, `pay_bill`, `pay_subscription`, `process_due_subscriptions`, `delete_transaction`) agar atomik dan teruji.
- Lampiran (foto struk) disimpan di Postgres (maks. 4 MB per berkas, batas body fungsi Vercel).
- Rate limiter AI masih per-instance.

## AI Assistant

- **Analisis otomatis** (`/api/insights`, `src/lib/insights.ts`): aturan tetap di atas data nyata — proyeksi pengeluaran, rasio sisa pemasukan, kategori melonjak, anggaran terlampaui, jatuh tempo, langganan, dana cadangan. Tanpa AI eksternal, diuji unit.
- **Tanya asisten** (`/api/ai/ask`, opsional): aktif bila `GEMINI_API_KEY` terisi. Hanya angka agregat bulan ini yang dikirim (tanpa nama rekening/orang/keterangan), AI hanya membaca dan tidak dapat mengubah data. Tanpa kunci, API mengembalikan 501 dan UI menjelaskannya.
- Tabungan = alokasi dari saldo rekening (tidak mengubah saldo, bukan pemasukan/pengeluaran); alokasi pada rekening tidak boleh melebihi saldonya.

## Import, Laporan, Backup

- **Import mutasi** (`/impor`): berkas `.csv` (dibaca di browser) atau `.xlsx` (diproses di server, `exceljs`). Kolom dideteksi otomatis dan bisa diubah; kategori disarankan lewat kata kunci; semua baris dapat dicek/diedit sebelum disimpan. Duplikat dicegah lewat hash (`import_hash`) sehingga mengimpor ulang atau berkas tumpang-tindih tidak menggandakan transaksi. Impor dapat dibatalkan dari riwayat. Batas: 4 MB, 5.000 baris dibaca, 2.000 baris per komit.
- **Laporan** (`/laporan`): ringkasan per periode dengan pembanding periode sebelumnya, per kategori, per rekening, pengeluaran terbesar. Transfer dan utang tidak dihitung sebagai pemasukan/pengeluaran.
- **Ekspor**: Excel (4 sheet), CSV (UTF-8 BOM), PDF (dibuat di browser, maks. 1.000 baris). Sel yang berawalan `= + - @` diberi awalan `'` untuk mencegah formula-injection.
- **Backup/Restore** (`/pengaturan/cadangan`): unduh seluruh data sebagai JSON; pemulihan mengganti seluruh data dalam satu transaksi (gagal = data lama utuh) dan memberi id baru, sehingga cadangan dari akun lain bisa dipulihkan. Wajib mengetik "GANTI". Foto struk/lampiran tidak ikut dicadangkan; restore terkompresi maks. ±4 MB (batas Vercel).

## Pengingat & Notifikasi

- Fungsi SQL `generate_reminders()` membuat pengingat secara **idempoten** (indeks unik, aman dipanggil berulang) untuk: tagihan/cicilan (sesuai `remind_days_before`, termasuk yang terlambat), langganan manual, utang/piutang, anggaran (80% dan terlampaui), target tabungan (tenggat ≤ 30 hari), dan catat harian (opsional, setelah 19.00).
- Dibuat saat pengguna membuka aplikasi (`GET /api/reminders`, ikon lonceng) dan oleh Vercel Cron `/api/cron/reminders` (`generate_all_reminders()`, juga membersihkan pengingat lama). Halaman `/notifikasi` untuk membaca/menandai; preferensi per jenis di Pengaturan.
- **Push (Web Push)**: Pengaturan → Notifikasi push → "Aktifkan di perangkat ini" (ada tombol uji). Langganan disimpan per perangkat (`push_subscriptions`, maks. 10 per akun). Cron `/api/cron/reminders` (12:00 UTC = 19:00 WIB) mengirim pengingat yang belum dibaca dan belum pernah di-push; lebih dari 3 diringkas jadi satu notifikasi. Isi mengikuti bahasa pengguna. Butuh env `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` (buat dengan `npm run vapid`, isi di Vercel; opsional `VAPID_SUBJECT`). Tanpa kunci, kartu push menampilkan "belum diaktifkan di server". Di iPhone/iPad, aplikasi harus dipasang ke layar utama dulu.
- Batasan: email/WhatsApp belum ada; pengingat tidak otomatis hilang saat tagihan dibayar, tetapi bisa ditandai dibaca.
- Keamanan: header HSTS, COOP, dan CSP sebagian (`frame-ancestors`, `base-uri`, `object-src`, `form-action`); CSP `script-src` belum diaktifkan karena akan memutus skrip Next.js/OCR tanpa nonce.

## Login Google & Lupa Kata Sandi

- **Login/daftar dengan Google** (OAuth 2.0 + PKCE, `src/server/google.ts`): satu tombol untuk tiga kasus — identitas sudah tertaut → masuk; email Google (terverifikasi) cocok dengan akun yang ada → **ditautkan** ke akun itu (data tetap utuh); belum ada akun → **dibuat otomatis** (tanpa kata sandi). Aktif bila `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` terisi; sengaja nonaktif di deploy *preview* karena redirect URI Google harus tetap.
- **Lupa kata sandi** (`/forgot-password`, `/reset-password`): token acak 256-bit, hanya hash disimpan, berlaku 1 jam, sekali pakai, hanya tautan terbaru yang berlaku. Jawaban permintaan selalu sama (anti enumerasi), dibatasi 5/jam per email dan 20/jam per IP. Setelah reset, **semua sesi akun dicabut**. Akun Google-saja bisa membuat kata sandi lewat alur yang sama.
- Email dikirim lewat **SMTP** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`; mis. Gmail dengan sandi aplikasi, ke alamat mana pun tanpa domain) atau **Resend** (`RESEND_API_KEY`, `EMAIL_FROM`; ke alamat mana pun hanya bila domain terverifikasi). SMTP didahulukan bila terisi. Tautan dibangun dari `APP_URL`/domain produksi Vercel, **bukan** header Host (anti host-header poisoning).
- Pengujian: `e2e/tahap7.cjs` memakai server Google tiruan dan outbox email berkas; alur dengan Google dan Resend **sungguhan** baru bisa dicoba setelah deploy dengan kredensial asli. `id_token` diterima langsung dari endpoint token Google lewat TLS, sehingga klaim (iss, aud, exp, nonce, email_verified) divalidasi tanpa memeriksa tanda tangan JWT.

## Bahasa (Indonesia / English)

- Pilih bahasa di halaman masuk (tombol ID/EN) atau **Pengaturan → Bahasa**. Pilihan disimpan di cookie `sft_lang` dan di profil (`profiles.language`), jadi ikut ke perangkat lain setelah masuk. Default: Indonesia.
- Kamus ada di `src/i18n/messages/*.ts` (pasangan `id` & `en` berdampingan; tipe memaksa kunci sama). Tes `src/i18n/messages.test.ts` menjaga paritas kunci dan variabel. Tambah teks baru lewat `useT()` (klien) atau `getT()` (server).
- Pesan galat server tetap ditulis Indonesia di kode, lalu diterjemahkan di `errorResponse` lewat `src/i18n/server-errors.ts` (tes memindai agar tidak ada pesan yang terlewat).
- Kategori bawaan dan rekening "Uang Tunai" mengikuti bahasa (kolom `categories.default_key`, migrasi `0008_i18n.sql`); nama yang sudah diubah pengguna tidak disentuh. Pengingat, insight, ekspor (CSV/Excel/PDF), email reset, dan prompt AI juga mengikuti bahasa pengguna.
- Input kalimat/suara dan struk memahami kalimat Indonesia **atau** Inggris ("bought coffee 25k yesterday with BCA"). OCR struk tetap memakai data bahasa Indonesia.

## CI/CD

GitHub Actions (`.github/workflows/ci-cd.yml`): tes + e2e pada setiap PR, deploy preview untuk PR, dan deploy produksi ke Vercel saat merge ke `main`. Langkah menghubungkan Vercel, Neon, dan secrets: [`docs/DEPLOY_VERCEL.md`](docs/DEPLOY_VERCEL.md).

## Menjalankan (lokal)

Butuh Node 20+ dan PostgreSQL 15+.

```bash
npm install
createdb sft
cp .env.example .env.local   # isi DATABASE_URL, mis. postgresql://user:pass@127.0.0.1:5432/sft
npm run db:migrate           # menerapkan db/migrations/*.sql
npm run dev                  # http://localhost:3000
```

Tes: `npm run test:unit` (pemroses kalimat & struk), `npm run test:db` (aturan keuangan, jadwal berulang & RLS; membuat ulang database `sft_test`, atur `TEST_DATABASE_URL` jika perlu).
Tes browser (butuh app berjalan + Playwright): `node e2e/tahap1.cjs` … `tahap9.cjs` (`SHOTS_DIR=/folder` untuk screenshot).

## Deploy ke Vercel

1. Import repo di Vercel. Di tab **Storage** tambahkan **Neon** (Marketplace) — `DATABASE_URL` terisi otomatis.
2. Tambahkan env `CRON_SECRET` (string acak panjang). Opsional: `GEMINI_API_KEY`.
3. Deploy. `vercel-build` menjalankan migrasi (`scripts/migrate.cjs`, memakai `DATABASE_URL_UNPOOLED` bila ada) lalu `next build`.
4. `vercel.json` mendaftarkan Cron harian `/api/cron/recurring` (00.00 WIB) untuk mencatat langganan otomatis; halaman Langganan juga memprosesnya saat dibuka. Cron Vercel plan gratis dibatasi sekali sehari.
5. PWA butuh HTTPS (otomatis di Vercel).

## Aturan perhitungan

Saldo = saldo awal + jumlah `transactions.signed_amount`; tidak ada saldo yang disimpan. Hanya `income`/`expense` yang masuk laporan pemasukan/pengeluaran; transfer dan utang-piutang hanya memindahkan kas. Transfer, utang, dan pembayaran utang berjalan atomik lewat fungsi RPC. `client_ref` mencegah data ganda (klik dua kali, sinkronisasi offline ulang).

## Pocket (alokasi virtual)

Setiap rekening non-kartu-kredit bisa punya banyak Pocket (`pockets`; nama sama boleh di rekening berbeda). Saldo Pocket dihitung dari `pocket_movements` (tidak ada saldo tersimpan). Rumus per rekening: **Belum dialokasikan = saldo aktual − total alokasi − dana yang disisihkan untuk kartu kredit**. Bila saldo turun lewat transaksi tanpa Pocket, rekening ditandai *teralokasi berlebih* dan pengguna diminta menyesuaikan; saldo Pocket tidak pernah diubah diam-diam.

Pada tiap pengeluaran non-kredit pengguna memilih metode (bawaan per rekening, bisa diganti per transaksi): **Direct** (saldo rekening dan Pocket sumber sama-sama berkurang), **Manual** (hanya rekening), atau **Belum dialokasikan** (ditolak bila tidak cukup, kecuali pengguna menyetujui). Metode, Pocket sumber, nominal alokasi, dan waktu tercatat di transaksi; mengubah/menghapus transaksi Direct menyesuaikan Pocket tanpa pengurangan ganda.

Pengeluaran kartu kredit bisa disertai penyisihan (tidak/sebagian/seluruh/nanti) dari Pocket rekening mana pun atau saldo belum dialokasikan. Menyisihkan **bukan** membayar kartu: pembayaran tetap transfer, dan memilih penyisihan saat membayar menandainya terpakai. Transfer antar-rekening bukan pemasukan/pengeluaran dan boleh langsung dialokasikan ke Pocket tujuan. **Atur alokasi** memindahkan saldo utama ke banyak Pocket sekaligus (atau mengatur saldo manual), dan **jadwal alokasi otomatis** (mingguan/bulanan) memindahkan uang dari saldo utama ke Pocket pada tanggalnya bila dananya cukup (cron harian `/api/cron/recurring`; bila belum cukup: tunggu atau lewati). Jadwal hanya memindah alokasi, tidak membuat transaksi. Backup/restore ikut membawa Pocket, alokasi, jadwal, dan penyisihan (cadangan lama tetap bisa dipulihkan).

## Offline & PWA

Service worker menyimpan aset statis dan halaman `/offline`. Transaksi yang dicatat saat offline disimpan di IndexedDB per akun (`sft-<userId>`), disinkronkan otomatis saat online, dan dihapus dari perangkat saat logout. Install: Android/Chrome/Edge lewat tombol "Pasang aplikasi"; iPhone/iPad lewat Safari → Bagikan → Tambah ke Layar Utama.

## Input suara, foto, dan AI

- **Suara/kalimat**: Web Speech API (`id-ID`) mengubah suara jadi teks; pemroses lokal (`src/lib/nlp`) memahami nominal ("20 ribu", "1,5 juta"), tanggal ("kemarin", "tadi pagi"), jenis (pemasukan, pengeluaran, transfer, utang, piutang, bayar utang, pelunasan), kategori, rekening, dan beberapa transaksi dalam satu kalimat. Angka berbentuk kata juga dipahami ("dua ratus lima puluh ribu", "dua setengah juta", "1 juta 500 ribu", slang "goceng", "ceban"). Web Speech meminta 5 alternatif hasil dan memilih yang paling mudah diurai; ucapan berhenti → otomatis diproses bila ada nominal. Bila peramban tidak mendukung/gagal dan `GEMINI_API_KEY` diisi, tersedia perekam cadangan (`/api/ai/transcribe`, maks. 30 dtk). Ketik mengalir seperti mencatat biasa, hasilnya persis sesuai ketikan (tanpa contoh/rekomendasi): satu baris satu catatan, baris tanpa nominal menyatu dengan baris berikutnya ("beli makan ayam" + "goreng 15.000 pake cc bca"), "transfer ke nindya 150.000 untuk pinjaman" jadi piutang, "uang masuk dari a 30.000" jadi pemasukan, "transfer dari A 3jt ke B 3jt kena admin 2.500" jadi satu transfer + biaya admin. Bila ada yang ambigu (rekening kembar, tujuan transfer kosong atau sama dengan sumber, "kirim ke Nindya" tanpa kata pinjaman), layar periksa menampilkan kotak "Perlu konfirmasi" dengan pilihan, dan tombol Simpan terkunci sampai dipilih. Klausa "uang masuk ke BCA sejumlah tersebut" dianggap sisi penerima transfer yang sama (bukan pemasukan ganda); singkatan "trf" dan akhiran "-nya" ("bank dkinya") dipahami. Analis lokal selalu dijalankan lebih dulu; Gemini (bila `GEMINI_API_KEY` terisi) hanya cadangan saat lokal tidak menemukan transaksi. Satu pesan boleh memuat banyak transaksi, dengan atau tanpa pemisah ("beli sabun 5.500 beli makan 12.000, terima gaji 5jt, pinjamkan Budi 200rb"): tiap nominal dipecah jadi transaksi sendiri, kategorinya ditebak dari kamus kata (termasuk nama kategori buatan Anda), dan utang/piutang dikenali (pinjam, kasbon, nalangin, pinjamkan, dll.). Mikrofon dijaga: bila menyala tetapi audio tak pernah mulai (±6 dtk), muncul pesan dan perekam cadangan disorot; ucapan yang selesai (hening ±2,5 dtk) otomatis diproses. Semua hasil tampil di layar konfirmasi yang bisa diedit; tidak ada yang tersimpan tanpa persetujuan.
- **Foto struk**: OCR berjalan di perangkat (Tesseract.js, bahasa Indonesia + Inggris). Aset OCR (~24 MB) disalin ke `public/ocr` saat `npm install` (tidak di-commit) dan di-host sendiri. OCR membaca foto asli (bukan versi kompres) lewat tiga tahap berurutan (perataan cahaya + regang kontras, hitam-putih adaptif, abu-abu), berhenti dini bila total terverifikasi; total divalidasi silang (kata kunci TOTAL, tunai − kembali, jumlah item, angka yang muncul di dua baris, koreksi salah-baca satu digit) dan hasil yang diragukan memunculkan peringatan "foto kurang jelas". Foto dikompres lalu disimpan sebagai lampiran transaksi.
- **Tur & Panduan**: akun baru otomatis mendapat tur 8 langkah (bisa dilewati) dan daftar "Langkah awal" di dashboard (progres nyata dari data, bisa disembunyikan). Menu **Panduan** menyimpan materi yang sama + FAQ, dan tur dapat diulang kapan saja. Status disimpan per akun di `profiles.tour_state` / `checklist_hidden` (migrasi 0013).
- **Performa & penyimpanan**: grafik (recharts) dimuat belakangan (dashboard 347 -> ±167 kB, laporan 297 -> ±162 kB JS awal); aset OCR/ikon di-cache 7 hari, lampiran `immutable`; cron harian menjalankan `housekeeping()` (sesi kedaluwarsa, percobaan login lama, token reset, pengingat lama).
- **Aksesibilitas**: tautan "Lompat ke konten utama", fokus terkunci dan dikembalikan pada dialog, indikator fokus keyboard, landmark berlabel, kontras warna WCAG AA (diperiksa otomatis dengan axe-core di e2e tahap 15), gerak halus mengikuti `prefers-reduced-motion`.
- **Akun gabungan (opsional, mis. suami-istri)**: Pengaturan > Akun gabungan. Pemilik mengundang pasangan lewat email; baru aktif setelah pasangan **menyetujui**. Pasangan lalu memakai satu data yang sama (pemilik data = yang mengundang; data lama pasangan tidak dihapus/digabung dan tampil lagi bila keluar). Salah satu pihak dapat memutuskan kapan saja. Teknis: tabel `household_links` (tanpa akses `app_user`), `app.user_id` = pemilik data dan `app.actor_id` = akun yang login; satu pasangan per pemilik, tanpa rantai akses. **Dicatat oleh & izin per bagian**: tiap transaksi menampilkan siapa yang mencatat (`transactions.created_by`, tampil di daftar & detail). Pemilik mengatur per bagian (transaksi, rekening, anggaran, tagihan, dll.) apakah pasangan **bisa ubah** atau **hanya lihat** (`household_links.permissions`), saat mengundang maupun sesudahnya. Ditegakkan server (403) di `route()` lewat `assertCanWrite`; UI menampilkan banner hanya-lihat dan menyembunyikan tombol tambah. Cadangan/pemulihan dan preferensi akun hanya untuk pemilik. Catatan: pada bagian "Bisa ubah" kedua pihak punya akses penuh.
- **AI opsional (Gemini)**: isi `GEMINI_API_KEY` (hanya di server) untuk hasil lebih akurat; `GEMINI_MODEL` opsional. Tanpa key, aplikasi memakai pemroses lokal. Jalur Gemini **belum diuji dengan API key nyata**.

- **Workspace (ruang keuangan)**: satu akun bisa punya beberapa ruang terpisah — **Pribadi** (bawaan), **Bersama** (mis. suami-istri) dan **Bisnis** — dan berpindah lewat pemilih di header **tanpa logout**. Tiap ruang punya rekening, kategori, anggaran, tabungan, laporan, dan pengingatnya sendiri. Kelola di Pengaturan > Kelola ruang: buat ruang, undang anggota lewat email (berlaku setelah disetujui), atur izin per bagian per anggota (bisa ubah / hanya lihat), keluarkan anggota, keluar dari ruang, ganti nama, dan hapus ruang (permanen, harus mengetik nama ruang). Teknis (migrasi `0016`): ruang tambahan = pemilik data tersendiri (baris `users` dengan `is_workspace = true`, email sintetis `.invalid`, tidak bisa login), jadi semua RLS (`user_id = app_uid()`) berlaku apa adanya; keanggotaan di `workspace_members` (server saja, tanpa akses `app_user`); ruang aktif disimpan di `sessions.workspace_id` dan divalidasi tiap permintaan (`getSessionUser` / `pickActive`). Akun gabungan lama (`household_links`) tetap berfungsi dan dihitung sebagai keanggotaan di ruang pemilik. Tidak ada transfer lintas ruang (catat sebagai pengeluaran di satu ruang dan pemasukan di ruang lain). Berpindah ruang memuat ulang halaman agar tidak ada data ruang lama tersisa; logout menghapus cache offline semua ruang; PIN kunci aplikasi per akun.

### Batasan browser
- Pengenalan suara: andal di Chrome/Edge (Android & desktop); Safari iOS/macOS terbatas; Firefox tidak mendukung. Chrome mengirim audio ke server Google sehingga perlu internet. Alternatif: ketik kalimat atau pakai dikte pada keyboard HP.
- Pada 9 struk sintetis uji (`e2e/bench-receipt.cjs`), 7 total dan 8 nama toko terbaca benar; 2 kasus terburuk (blur berat, foto gelap & miring) tetap bisa salah tetapi memicu peringatan. Jalur Gemini dan perekam audio belum diuji dengan kunci/mikrofon nyata; Web Speech tidak teruji di browser headless.
- OCR struk bersifat perkiraan; foto yang terang, datar, dan tajam memberi hasil terbaik. Selalu periksa nominalnya.
- Foto hanya bisa diproses saat browser sudah memuat aset OCR (pertama kali butuh internet).
