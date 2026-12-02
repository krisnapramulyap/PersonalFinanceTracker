# Smart Finance Tracker

Aplikasi pencatatan keuangan pribadi (Next.js 15 + TypeScript + Tailwind + Supabase), responsif dan bisa dipasang sebagai PWA.

## Status

| Tahap | Isi | Status |
|---|---|---|
| 1 | Setup, UI, database + RLS, autentikasi, dashboard, PWA, antrean offline | **Selesai & diuji** |
| 2 | Riwayat transaksi, kategori, input suara/kalimat, input foto struk (OCR) | **Selesai & diuji** (lihat batasan) |
| 3 | Rekening, transfer, utang-piutang, tagihan, langganan | Belum (logika DB sudah ada) |
| 4 | Anggaran, target tabungan, AI analyst | Belum |
| 5 | Import mutasi, laporan, ekspor, backup/restore | Belum |
| 6 | Pengingat, optimasi, keamanan | Belum |

## Menjalankan (lokal)

Butuh Node 20+ dan Docker.

```bash
npm install
npx supabase start          # database + auth lokal; salin API URL & anon key
cp .env.example .env.local  # isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY
npx supabase db reset       # terapkan migrasi di supabase/migrations
npm run dev                 # http://localhost:3000
```

Tes: `npm run test:unit` (pemroses kalimat & struk), `npm run test:db` (aturan keuangan & RLS, butuh `supabase start`).
Tes browser (butuh app berjalan + Playwright): `node e2e/tahap1.cjs` dan `node e2e/tahap2.cjs` (`SHOTS_DIR=/folder` untuk screenshot).

## Supabase (produksi, gratis)

1. Buat project di supabase.com. Jalankan isi `supabase/migrations/*.sql` berurutan di SQL Editor (atau `npx supabase link` lalu `npx supabase db push`).
2. Authentication → URL Configuration: isi Site URL dan Redirect URL (`https://domain-anda/auth/callback`).
3. Isi `.env.local` / environment hosting dengan URL dan anon key project. Jangan pernah memakai `service_role` key di frontend.
4. Deploy ke Vercel (plan gratis). PWA butuh HTTPS.

## Aturan perhitungan

Saldo = saldo awal + jumlah `transactions.signed_amount`; tidak ada saldo yang disimpan. Hanya `income`/`expense` yang masuk laporan pemasukan/pengeluaran; transfer dan utang-piutang hanya memindahkan kas. Transfer, utang, dan pembayaran utang berjalan atomik lewat fungsi RPC. `client_ref` mencegah data ganda (klik dua kali, sinkronisasi offline ulang).

## Offline & PWA

Service worker menyimpan aset statis dan halaman `/offline`. Transaksi yang dicatat saat offline disimpan di IndexedDB per akun (`sft-<userId>`), disinkronkan otomatis saat online, dan dihapus dari perangkat saat logout. Install: Android/Chrome/Edge lewat tombol "Pasang aplikasi"; iPhone/iPad lewat Safari → Bagikan → Tambah ke Layar Utama.

## Input suara, foto, dan AI

- **Suara/kalimat**: Web Speech API (`id-ID`) mengubah suara jadi teks; pemroses lokal (`src/lib/nlp`) memahami nominal ("20 ribu", "1,5 juta"), tanggal ("kemarin", "tadi pagi"), jenis (pemasukan, pengeluaran, transfer, utang, piutang, bayar utang, pelunasan), kategori, rekening, dan beberapa transaksi dalam satu kalimat. Semua hasil tampil di layar konfirmasi yang bisa diedit; tidak ada yang tersimpan tanpa persetujuan.
- **Foto struk**: OCR berjalan di perangkat (Tesseract.js, bahasa Indonesia + Inggris). Aset OCR (~24 MB) disalin ke `public/ocr` saat `npm install` (tidak di-commit) dan di-host sendiri. Foto dikompres lalu disimpan sebagai lampiran transaksi.
- **AI opsional (Gemini)**: isi `GEMINI_API_KEY` (hanya di server) untuk hasil lebih akurat; `GEMINI_MODEL` opsional. Tanpa key, aplikasi memakai pemroses lokal. Jalur Gemini **belum diuji dengan API key nyata**.

### Batasan browser
- Pengenalan suara: andal di Chrome/Edge (Android & desktop); Safari iOS/macOS terbatas; Firefox tidak mendukung. Chrome mengirim audio ke server Google sehingga perlu internet. Alternatif: ketik kalimat atau pakai dikte pada keyboard HP.
- OCR struk bersifat perkiraan; foto yang terang, datar, dan tajam memberi hasil terbaik. Selalu periksa nominalnya.
- Foto hanya bisa diproses saat browser sudah memuat aset OCR (pertama kali butuh internet).
