# Smart Finance Tracker

Aplikasi pencatatan keuangan pribadi (Next.js 15 + TypeScript + Tailwind + Supabase), responsif dan bisa dipasang sebagai PWA.

## Status

| Tahap | Isi | Status |
|---|---|---|
| 1 | Setup, UI, database + RLS, autentikasi, dashboard, PWA, antrean offline | **Selesai & diuji** |
| 2 | Riwayat transaksi, kategori, input suara, input foto/OCR | Belum |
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

Tes aturan keuangan & RLS (27 pemeriksaan): `npm run test:db`.

## Supabase (produksi, gratis)

1. Buat project di supabase.com. Jalankan isi `supabase/migrations/*.sql` berurutan di SQL Editor (atau `npx supabase link` lalu `npx supabase db push`).
2. Authentication → URL Configuration: isi Site URL dan Redirect URL (`https://domain-anda/auth/callback`).
3. Isi `.env.local` / environment hosting dengan URL dan anon key project. Jangan pernah memakai `service_role` key di frontend.
4. Deploy ke Vercel (plan gratis). PWA butuh HTTPS.

## Aturan perhitungan

Saldo = saldo awal + jumlah `transactions.signed_amount`; tidak ada saldo yang disimpan. Hanya `income`/`expense` yang masuk laporan pemasukan/pengeluaran; transfer dan utang-piutang hanya memindahkan kas. Transfer, utang, dan pembayaran utang berjalan atomik lewat fungsi RPC. `client_ref` mencegah data ganda (klik dua kali, sinkronisasi offline ulang).

## Offline & PWA

Service worker menyimpan aset statis dan halaman `/offline`. Transaksi yang dicatat saat offline disimpan di IndexedDB per akun (`sft-<userId>`), disinkronkan otomatis saat online, dan dihapus dari perangkat saat logout. Install: Android/Chrome/Edge lewat tombol "Pasang aplikasi"; iPhone/iPad lewat Safari → Bagikan → Tambah ke Layar Utama.
