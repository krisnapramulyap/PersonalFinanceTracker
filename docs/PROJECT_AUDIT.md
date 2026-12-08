# Audit Web PWA (Phase 0) — Smart Finance Tracker

Dasar: kode di repo (bukan situs produksi), diperiksa pada `main` setelah PR #81. Status dibuktikan dari kode/migrasi/tes; yang belum diverifikasi ditandai.

## Stack & arsitektur
Next.js 15 + React + TypeScript + Tailwind; rute API Route Handler (`src/app/api/**`), dibungkus `route()` (`src/server/http.ts`): cek origin → sesi/Bearer → satu transaksi DB sebagai `app_user` (RLS aktif) → galat seragam. Postgres via `pg` (RLS 32 pernyataan di migrasi), 29 migrasi aditif (`db/migrations`, dijalankan `scripts/migrate.cjs` saat `vercel-build`). Uang `numeric(18,2)`, saldo diturunkan dari transaksi. Tes: 210 unit, 26 berkas SQL (`db/tests`), 63 e2e (`e2e/`, dijalankan CI).

## Sudah ada (terverifikasi)
Auth email+sandi, Google, reset sandi, sesi + refresh token berotasi, daftar/cabut sesi, Bearer untuk native, OAuth Code+PKCE; rekening (saldo turunan, penyesuaian bertanggal), kategori + subkategori, transaksi (CRUD, `if_version`, `client_ref` idempoten), transfer, refund, Pocket + alokasi + reservasi CC, kartu kredit, utang/piutang, tabungan, anggaran, tagihan, langganan, investasi (posisi/transaksi/harga manual/impor CSV), kekayaan bersih, laporan, impor/ekspor, cadangan/pulihkan, lampiran, push, ruang kerja + anggota + izin (akun gabungan), AI Gemini BYOK (+ kunci terenkripsi opsional), kotak masuk email (Gmail baca-saja + tempel), PWA (SW v5, antrean offline IndexedDB, sinkron inkremental `/api/sync` + tombstone).

## Sebagian
- **Space**: ada `workspaces`/`workspace_members` + izin per bagian; belum peran owner/admin/editor/viewer yang granular, undangan berbasis token, log aktivitas, laporan konsolidasi.
- **Offline**: antrean untuk pencatatan/ubah/hapus transaksi; modul lain belum.
- **Multi-mata uang**: kolom `accounts.currency` ada; belum kurs, nilai dasar, stempel kurs.
- **Periode keuangan**: tidak ada periode gajian/kustom di server (hanya parser teks mengenal "gajian").

## Belum ada
mesin aturan transaksi, rollover anggaran, split bill, bot WhatsApp/Telegram, NFC e-money, penyimpanan objek tahan lama untuk lampiran (saat ini tabel `attachment_data` di DB), harga pasar otomatis, Sign in with Apple, `GET /accounts` (daftar rekening lewat dashboard/sync), skema respons rinci per endpoint.

## Kesenjangan kontrak API (terhadap WEB_MASTER_PROMPT §2)
| Spek | Kini | Keputusan |
|---|---|---|
| Basis `/api/v1` | ✅ alias rewrite dari `/api/*` (satu kode) | dipertahankan |
| Amplop `{data,meta}` | ❌ badan polos | **tidak diubah**: iOS sudah memakai badan polos; amplop hanya via versi baru bila disetujui |
| Galat `{error:{code,message,details,requestId}}` | `{error:string, code?}` | **ditambah `requestId` + header `x-request-id`** (aditif, kompatibel) |
| Paginasi kursor | offset/limit di transaksi; `since` di sync | sync sudah kursor; transaksi masih offset |
| ETag/If-Match | `if_version` (badan) | dipertahankan, didokumentasi |
| Idempotensi | `client_ref` per entri | dipertahankan; header `Idempotency-Key` belum |
| Sumber daya `/spaces`, `/credit-cards`, `/transaction-rules`, dst. | path berbeda atau tidak ada | pemetaan di `FEATURE_PARITY_MATRIX.md` |

## Keamanan (ringkas; rinci di SECURITY.md)
Baik: RLS + `app_user`, cek origin (CSRF), SameSite cookie, batas percobaan masuk (`auth_attempts`), header keamanan, vault AES-256-GCM, token Bearer (hashing di DB belum diverifikasi), `user_id` klien tidak dipercaya. Temuan: `npm audit --omit=dev` melaporkan postcss (via next, high), unzipper (high), uuid, glob (moderate) — perbaikannya `--force` (perubahan besar), jadi **butuh persetujuan** sebelum diterapkan. CSP belum membatasi `script-src`.

## Migrasi
Seluruh pekerjaan berikutnya aditif; tanpa migrasi destruktif. Space granular memerlukan migrasi baru → menunggu persetujuan eksplisit sesuai aturan proyek.

## Pembaruan
- Mode pelacakan + modul manual + widget dasbor: selesai (migrasi 0031). Mode hanya menyaring menu dan widget; data/rute tidak berubah.
