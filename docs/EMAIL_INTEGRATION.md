# Impor email bank (Gmail)

Status: kode server dan iOS ada; **belum pernah diuji dengan Google atau email bank asli**.

## Cara kerja
1. iOS → Lainnya → Email bank → Sambungkan Gmail (izin `gmail.readonly`, tanpa kata sandi email).
2. Tombol **Periksa email baru** membaca email 30 hari terakhir dari pengirim bank yang dikenal (maks. 25 per tekan).
3. Hasil masuk kotak tinjau. Tidak ada yang tercatat sebelum pengguna menyimpan (`POST /entries`, `client_ref` = id impor).

Yang disimpan: hasil bacaan (bank, pengirim, judul, nominal, tanggal, merchant, referensi, 4 digit) dan refresh token
terenkripsi AES-256-GCM. Isi email tidak disimpan dan tidak dikirim ke Gemini. Email OTP tidak disimpan isinya.
Data ini milik akun yang login, bukan ruang bersama.

## Menyiapkan (dilakukan pemilik aplikasi)
1. Google Cloud Console → buat **proyek baru** (jangan proyek login Google web: scope ini bisa mengganggu verifikasinya).
2. Aktifkan **Gmail API**.
3. Layar persetujuan OAuth: tipe External, status **Testing**, tambahkan alamat Gmail Anda sebagai test user,
   tambahkan scope `https://www.googleapis.com/auth/gmail.readonly`.
4. Credentials → OAuth client ID → **Web application**. Authorized redirect URI:
   `https://personal-finance-tracker-henna-kappa.vercel.app/api/email-integrations/gmail/callback`
5. Di Vercel (Production, Sensitive): `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, dan `EMAIL_TOKEN_SECRET`
   (acak, minimal 32 karakter, mis. `openssl rand -hex 32`). Jangan tempel nilainya di chat atau repo.
6. Merge ke `main`: deploy menjalankan migrasi `0025_email.sql` (hanya menambah tiga tabel).

`APP_URL` harus sama dengan domain pada redirect URI.

## Batasan
- Mode Testing Google: izin berlaku sekitar 7 hari, lalu perlu disambungkan ulang. Rilis publik butuh verifikasi Google.
- Parser masih **umum**, belum disesuaikan dengan email BCA, Mandiri, BRI/BNI/CIMB, bank digital, atau e-wallet mana pun.
  Daftar domain pengirim di `src/lib/email/parse.ts` juga belum diverifikasi.
- Belum ada: impor otomatis tanpa tinjauan, sinkronisasi latar belakang, penyedia selain Gmail, baca biaya transfer
  dan nama pengirim/penerima, pemetaan manual di luar saat konfirmasi, tampilan di web.
- "Hapus hasil bacaan" menyisakan ID pesan dan statusnya supaya email yang sama tidak diimpor lagi.

## Menyempurnakan parser
Perlu 1–2 contoh email per sumber dengan nama, nomor rekening/kartu, saldo, dan referensi diganti angka palsu
(pertahankan susunan dan label). Sertakan alamat pengirimnya. Contoh asli tanpa disamarkan jangan dikirim atau di-commit.

## Tes
`src/lib/email/*.test.ts`, `db/tests/tahap29.sql`, `e2e/tahap54.cjs` (Google tiruan), `EmailTests.swift`.
