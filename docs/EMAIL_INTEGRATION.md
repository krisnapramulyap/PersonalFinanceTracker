# Impor email bank (Gmail)

Notifikasi bank masuk ke **satu kotak masuk** (`inbox_items`, halaman web "Kotak masuk"), lalu diperiksa pengguna.
Ada dua jalan masuk:

- **Tempel manual** (web dan iOS): tidak butuh persiapan apa pun.
- **Gmail** (iOS): kode server dan aplikasi ada, **belum pernah diuji dengan Google atau email bank asli**.

## Cara kerja Gmail
1. iOS → Lainnya → Kotak masuk bank → Sambungkan Gmail (izin `gmail.readonly`, tanpa kata sandi email).
2. **Periksa email baru** membaca email 30 hari terakhir dari pengirim bank yang dikenal (maks. 25 per tekan).
3. OTP dan promo dilewati. Pengurainya sama dengan tempel manual (`src/lib/bank-email.ts`).
4. Draf masuk ke kotak masuk **ruang keuangan yang sedang aktif**. Tidak ada yang tercatat sebelum disimpan
   (`POST /entries`, `client_ref` = id item).

Isi email tidak disimpan (hanya pengirim, judul, dan hasil bacaan) dan tidak dikirim ke Gemini. Refresh token disimpan
terenkripsi AES-256-GCM dan hanya milik akun yang login.

## Menyiapkan (dilakukan pemilik aplikasi)
1. Google Cloud Console → buat **proyek baru** (jangan proyek login Google web: scope ini bisa mengganggu verifikasinya).
2. Aktifkan **Gmail API**.
3. Layar persetujuan OAuth: tipe External, status **Testing**, tambahkan alamat Gmail Anda sebagai test user,
   tambahkan scope `https://www.googleapis.com/auth/gmail.readonly`.
4. Credentials → OAuth client ID → **Web application**. Authorized redirect URI:
   `https://personal-finance-tracker-henna-kappa.vercel.app/api/email-integrations/gmail/callback`
5. Di Vercel (Production, Sensitive): `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, dan `EMAIL_TOKEN_SECRET`
   (acak, minimal 32 karakter, mis. `openssl rand -hex 32`). Jangan tempel nilainya di chat atau repo.
6. Merge ke `main`: deploy menjalankan migrasi `0029_gmail.sql` (hanya menambah dua tabel).

`APP_URL` harus sama dengan domain pada redirect URI.

## Batasan
- Mode Testing Google: izin berlaku sekitar 7 hari, lalu perlu disambungkan ulang. Rilis publik butuh verifikasi Google.
- Pengurai masih umum, belum disesuaikan dengan email bank tertentu. Daftar domain pengirim di
  `src/lib/email/gmail-message.ts` belum diverifikasi. Email yang nominalnya tidak terbaca hanya dilaporkan jumlahnya.
- Pemetaan rekening per bank diingat di perangkat; 4 digit akhir tidak dipakai.
- Notifikasi yang sama dari tempel manual dan Gmail bisa muncul dua kali; layar periksa memperingatkan nominal yang
  sama di hari itu.
- Belum ada: impor otomatis tanpa tinjauan, sinkronisasi latar belakang, penyedia selain Gmail, tombol sambung di web.
- "Hapus draf dari Gmail" menyisakan ID pesan supaya email yang sama tidak diimpor lagi.

## Menyempurnakan parser
Perlu 1–2 contoh email per sumber dengan nama, nomor rekening/kartu, saldo, dan referensi diganti angka palsu
(pertahankan susunan dan label). Sertakan alamat pengirimnya. Contoh asli tanpa disamarkan jangan dikirim atau di-commit.

## Tes
`src/lib/email/*.test.ts`, `src/lib/bank-email.test.ts`, `db/tests/tahap33.sql`, `e2e/tahap60.cjs` (Google tiruan),
`EmailTests.swift`.
