# Menghubungkan ke Vercel + CI/CD

Alur otomatis (`.github/workflows/ci-cd.yml`):

| Kejadian | Yang berjalan |
|---|---|
| Pull request | Typecheck → tes unit → tes database → build + e2e browser (tahap 1–6) → **deploy preview** + komentar URL di PR |
| Push/merge ke `main` | CI yang sama → **deploy produksi** (`vercel build --prod`, termasuk migrasi DB) → smoke test `/login` |

Deploy produksi hanya jalan jika CI lulus. Migrasi database berjalan di langkah build (`npm run vercel-build`).

## 1. Buat project Vercel (sekali, ±5 menit)

1. vercel.com → **Add New → Project** → impor repo `krisnapramulyap/personalfinancetracker`.
   Framework: Next.js (otomatis). **Matikan auto-deploy Git** agar tidak ganda dengan GitHub Actions:
   *Project → Settings → Git → Ignored Build Step* isi `exit 0`  (atau *Disconnect* repo setelah project dibuat).
2. **Storage → Marketplace → Neon (Postgres)** → hubungkan ke project. `DATABASE_URL` (dan `DATABASE_URL_UNPOOLED`) terisi otomatis.
   - Disarankan membuat **branch Neon terpisah untuk Preview** dan hanya memberi variabel itu ke environment *Preview*, supaya preview tidak menyentuh data produksi.
3. **Settings → Environment Variables**:
   | Nama | Environment | Catatan |
   |---|---|---|
   | `CRON_SECRET` | Production, Preview | string acak panjang (mis. `openssl rand -hex 32`); wajib agar cron berjalan |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Production, Preview | pasangan kunci untuk notifikasi push; buat di komputer Anda dengan `npm run vapid`. Kunci privat rahasia. Opsional: `VAPID_SUBJECT` (mis. `mailto:anda@contoh.com`) |
   | `AI_KEY_VAULT_SECRET` | Production | opsional, ≥32 karakter acak (`openssl rand -base64 48`); mengaktifkan "ingat kunci Gemini di server" (terenkripsi). Jangan diubah setelah dipakai: kunci tersimpan jadi tidak terbaca |
   | `MIGRATE_PREVIEW` = `1` | Preview | **hanya** bila Preview memakai database/branch sendiri; tanpa ini build preview tidak menjalankan migrasi |

## 2. Ambil 3 nilai untuk GitHub

Di terminal Anda sendiri (login Vercel interaktif):

```bash
npm i -g vercel
vercel login
vercel link          # pilih project tadi; menghasilkan .vercel/project.json
cat .vercel/project.json   # berisi orgId dan projectId
```

Token: vercel.com/account/tokens → **Create Token** (scope: tim/akun project ini).

## 3. Simpan sebagai GitHub secrets

Repo → *Settings → Secrets and variables → Actions → New repository secret*:

- `VERCEL_TOKEN` — token di atas
- `VERCEL_ORG_ID` — `orgId`
- `VERCEL_PROJECT_ID` — `projectId`

Atau lewat CLI: `gh secret set VERCEL_TOKEN`, dst.

## 4. Cabang `main`

Workflow produksi dipicu oleh push ke **`main`**. Repo saat ini baru punya `feat/tahap-1-foundation`; buat PR ke `main` lalu merge (atau ganti nama/atur *default branch*). Rekomendasi: aktifkan *Branch protection* di `main` dengan status check wajib `Typecheck, tes unit & tes database` dan `Tes end-to-end (browser)`.

## 5. Setelah deploy pertama

- Buka `https://<domain>/register` dan buat akun.
- Cek cron di Vercel → *Settings → Cron Jobs* (`/api/cron/recurring`, `/api/cron/reminders`, harian 17:00/17:30 UTC = 00:00/00:30 WIB). Vercel Hobby hanya mengizinkan cron harian — jadwal ini sudah sesuai.
- Rollback: Vercel → Deployments → *Promote* deploy sebelumnya. Migrasi bersifat maju-saja; tulis migrasi baru yang kompatibel mundur.

## 6. Login Google & email reset kata sandi

**Google** (console.cloud.google.com → APIs & Services):
1. *OAuth consent screen*: tipe External, isi nama aplikasi & email; scope cukup `openid`, `email`, `profile` (tidak perlu verifikasi Google untuk scope ini). Sementara berstatus *Testing*, tambahkan akun Anda di *Test users* — atau klik *Publish app*.
2. *Credentials → Create credentials → OAuth client ID → Web application*.
3. *Authorized redirect URIs* (harus persis): `https://<domain-produksi>/api/auth/google/callback` (dan `http://localhost:3000/api/auth/google/callback` untuk lokal).
4. Di Vercel (Production): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Sensitive), dan `APP_URL=https://<domain-produksi>` bila memakai domain kustom.

### Masuk dengan Google di aplikasi iOS
1. Google Cloud Console (proyek yang sama) → Google Auth Platform → Clients → Create client → jenis **iOS**.
2. Bundle ID: `com.krisnapramulya.SmartFinanceTracker`.
3. Salin Client ID (`….apps.googleusercontent.com`; bukan rahasia) ke Vercel (Production) sebagai `GOOGLE_IOS_CLIENT_ID`, lalu deploy ulang.
Selama variabel ini kosong, aplikasi iOS tetap menawarkan masuk lewat web seperti sebelumnya.

## Sambungan Gmail (Kotak masuk, baca-saja)
1. Google Cloud Console → proyek yang sama → **Gmail API: Enable**.
2. OAuth consent screen → tambahkan scope `.../auth/gmail.readonly`; status *Testing* + tambahkan email Anda sebagai *Test user* (cukup untuk pemakaian pribadi; izin kedaluwarsa tiap 7 hari — tekan "Hubungkan ulang").
3. Pada OAuth client (Web) tambahkan Authorized redirect URI: `https://<domain>/api/inbox/connect/gmail/callback` (selain URI login Google yang sudah ada).
4. Vercel: `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` (Sensitive) — boleh dikosongkan bila memakai client yang sama dengan `GOOGLE_CLIENT_ID/SECRET`. **Wajib** `AI_KEY_VAULT_SECRET` (≥32 karakter) karena token penyegar dienkripsi dengan kunci itu.
5. Jangan pernah menempel Client Secret di chat/repo; bila bocor, buat secret baru di Google Cloud dan ganti di Vercel.
Tombol Google otomatis tampil setelah kedua variabel terisi; di deploy Preview sengaja tidak tampil.

**Email reset kata sandi** — pilih salah satu penyedia (SMTP didahulukan bila `SMTP_HOST` terisi):

*Opsi A — Gmail SMTP (tanpa domain, bisa ke alamat mana pun):*
1. Akun Google Anda → Keamanan → aktifkan *Verifikasi 2 langkah* → *Sandi aplikasi* (App passwords) → buat satu (16 karakter).
2. Di Vercel (Production): `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<alamat Gmail Anda>`, `SMTP_PASS=<sandi aplikasi>` (Sensitive). Opsional `EMAIL_FROM="Smart Finance <alamat-gmail-anda>"` (pengirim harus sama dengan `SMTP_USER`). Batas Gmail ±500 email/hari, cukup untuk reset kata sandi.
3. Redeploy.

*Opsi B — Resend (butuh domain sendiri):*
1. Buat API key → Vercel (Production): `RESEND_API_KEY` (Sensitive).
2. Verifikasi domain Anda di Resend → *Domains*, lalu set `EMAIL_FROM="Smart Finance <noreply@domain-anda.com>"`. Tanpa domain, Resend hanya mengizinkan pengirim `onboarding@resend.dev` dan hanya ke email pemilik akun Resend, sehingga pengguna lain tidak menerima email.

## Harga emas per merek (opsional)
1. Daftar di https://emas.maulanar.my.id/register dan salin API key dari dasbornya. Paket gratis: 30 permintaan per bulan (halaman harga mereka, dibaca 8 Desember 2026); aplikasi menyimpan hasil 24 jam sehingga satu permintaan memuat semua merek.
2. Vercel → Project → Settings → Environment Variables → tambahkan `EMAS_API_KEY` untuk Production, lalu deploy ulang.
3. Jangan menaruh kunci di repo atau chat.

## Harga saham BEI (opsional)
1. Daftar di https://stock.arjum.com dan buat API key (gratis 1.000 permintaan per hari; satu kode saham = 1).
2. Vercel → Project → Settings → Environment Variables → tambahkan `IDX_API_KEY` untuk Production, lalu deploy ulang.
3. Jangan menaruh kunci di repo atau chat. Kunci ini dipakai bersama oleh semua pengguna instalasi Anda.
