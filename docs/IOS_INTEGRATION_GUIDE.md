# Panduan integrasi iOS (kontrak untuk aplikasi SwiftUI)

Dokumen ini adalah kontrak antara backend Smart Finance Tracker dan klien iOS. Aplikasi iOS **belum dibangun** (butuh Mac, Xcode, akun Apple Developer). Semua yang tertulis "ada" sudah berjalan di backend dan diuji; yang tertulis "belum ada" adalah celah yang harus ditutup sebelum/selama pembuatan klien.

## 1. Konfigurasi
- Basis URL: `https://<host>/api/v1` (alias dari `/api`, rewrite di `next.config.ts`). Semua rute di bagian 3 tersedia di bawah `/api/v1`.
- Format JSON, UTF-8. Waktu ISO 8601 dengan offset (`2026-12-07T09:30:00+07:00`). Tanggal murni `YYYY-MM-DD`. Zona waktu bawaan Asia/Jakarta (tersimpan di preferensi pengguna).
- Uang: string/angka desimal `numeric(18,2)` dari server. Di Swift pakai `Decimal`, bukan `Double`. Kirim ke server sebagai angka JSON dengan paling banyak 2 desimal.

## 2. Autentikasi
- Masuk: `POST /api/v1/auth/token` `{email, password, device_name?}` → `{token, token_type:"Bearer", expires_at, refresh_token, refresh_expires_at, user}`. Token akses 1 jam; simpan `refresh_token` di Keychain, tukar lewat `POST /api/v1/auth/refresh` (rotasi tiap pakai; refresh token lama yang dipakai ulang mencabut sesi → minta login ulang). Perangkat tampil di Pengaturan › Perangkat & sesi, dan bisa dicabut lewat `/auth/sessions`.
- Setiap request: `Authorization: Bearer <token>`. Simpan token di **Keychain** (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`), jangan di UserDefaults.
- Token berlaku 30 hari, diperpanjang otomatis bila dipakai lewat separuh masa. Keluar: `POST /api/v1/auth/logout`. Respons 401 = hapus token lokal dan tampilkan layar masuk.
- Pembatas percobaan: 8 percobaan/15 menit per email+IP (respons 429).
- ID pengguna tidak pernah dikirim klien; server menentukan dari token. Setiap request berjalan di bawah RLS.
- **Sudah ada:** refresh token berotasi, daftar/cabut sesi perangkat, dan **OAuth 2.0 Authorization Code + PKCE (S256)**:
  1. Buat `code_verifier` acak (43–128 karakter) dan `code_challenge = base64url(SHA-256(verifier))`.
  2. Buka `ASWebAuthenticationSession` ke `GET /oauth/authorize?response_type=code&client_id=smart-finance-ios&redirect_uri=smartfinancetracker://oauth/callback&code_challenge=…&code_challenge_method=S256&state=…`. Pengguna masuk (email/kata sandi atau Google) lalu menekan **Izinkan**.
  3. Aplikasi menerima `smartfinancetracker://oauth/callback?code=…&state=…` (atau `error=access_denied`). Periksa `state`.
  4. `POST /api/oauth/token` (form atau JSON) `grant_type=authorization_code&client_id=smart-finance-ios&code=…&code_verifier=…&redirect_uri=…` → `{access_token, token_type: "Bearer", expires_in, refresh_token, refresh_expires_at}`. Kode berlaku 2 menit dan sekali pakai (percobaan salah menghanguskannya).
  5. Perbarui dengan `grant_type=refresh_token&refresh_token=…` (dirotasi; pemakaian ulang mencabut sesi). Simpan token di Keychain.
  - Metadata: `GET /.well-known/oauth-authorization-server`. Redirect URI tambahan (mis. Universal Link) lewat env server `OAUTH_REDIRECT_URIS` (dipisah koma, harus persis sama).
- **Belum ada:** Sign in with Apple.

## 3. Endpoint (ringkas)
Auth: `auth/token`, `auth/refresh`, `auth/sessions`, `auth/logout`, `auth/me`, `auth/register`, `auth/forgot`, `auth/reset`.
Referensi & ringkasan: `ref` (rekening, kategori, Pocket aktif), `dashboard`, `net-worth`, `reports`, `insights`, `reminders`.
Keuangan: `accounts`, `transactions` (baca, filter), `entries` (tulis: income/expense/transfer/utang, idempoten), `categories`, `pockets` (+`allocate`, `move`, `set`), `pocket-schedules`, `reservations` (reservasi kartu kredit), `budgets`, `savings` (+`moves`), `debts` (+`payments`), `bills` (+`pay`), `subscriptions` (+`pay`), `attachments`.
Sinkronisasi: `sync`. Pengaturan: `preferences`, `lang`, `push`, `workspaces` (ruang bersama), `household`, `onboarding`, `backup`, `export`, `import/*`.
AI (saat ini): `ai/parse`, `ai/receipt`, `ai/transcribe`, `ai/ask` (lihat bagian 8).
Detail bentuk request/response yang stabil: `API_DOCUMENTATION.md`. Spesifikasi mesin-baca: `docs/openapi.json` (OpenAPI 3.1, dibuat `node scripts/gen-openapi.cjs`, dijaga tes agar sinkron dengan rute). **Belum ada:** skema respons rinci untuk sebagian besar endpoint, email bank, NFC.

## 4. Galat
`{ "error": "pesan Indonesia/Inggris sesuai bahasa", "code"?: "..." }`. Status: 400 validasi, 401 belum masuk, 403 izin (izin per bagian di ruang bersama), 404, 409 konflik/duplikat, 429 terlalu banyak percobaan, 5xx galat server. Tampilkan `error` ke pengguna; jangan mengurai teksnya. Kode string terstruktur belum konsisten di semua rute.

## 5. Idempotensi
Penulisan `entries`, transfer, utang, setoran tabungan, dan pembayaran menerima `client_ref` (UUID dibuat klien per operasi). Mengirim ulang `client_ref` yang sama aman: tidak membuat data ganda. Antrean offline klien harus menyimpan `client_ref` per operasi dan memutar ulang saat online.

## 6. Sinkronisasi
`GET /sync?since=<cursor>&limit=` mengembalikan perubahan (`upsert`/`delete`) lintas 15 tabel dengan `cursor` dan `has_more`. Ulangi sampai `has_more=false`; simpan `cursor` terakhir. Upsert idempoten. Tombstone 180 hari: bila sinkronisasi terakhir lebih lama, ulang dari `since=0`. Lakukan sinkronisasi penuh berkala (mis. harian) karena nomor urut diberikan saat tulis, bukan saat commit.
- **Belum ada:** `if_version` (deteksi suntingan bersamaan). Saat ini suntingan baris yang sama = penulisan terakhir menang. Untuk operasi finansial, klien sebaiknya hanya mengirim koreksi eksplisit dan menampilkan konflik kepada pengguna sampai `if_version` ada.
- Saldo rekening/Pocket/utang adalah **turunan**; klien menghitung dari baris sinkronisasi atau membaca `ref`/`dashboard`, tidak menyimpannya sebagai sumber kebenaran.

## 7. Aturan keuangan (wajib sama di iOS)
- Basis kas. Transfer bukan pemasukan/pengeluaran. Pocket adalah klasifikasi alokasi, bukan aset tambahan. Reservasi kartu kredit bukan pengeluaran dan tidak mengurangi saldo atau utang kartu. Pembayaran kartu tidak dihitung pengeluaran kedua kali. Utang/piutang hanya menggerakkan kas (meminjam bukan pemasukan; membayar pokok bukan pengeluaran konsumsi). Pembelian investasi bukan pengeluaran konsumsi.
- Kekayaan bersih = `GET /net-worth` (aset − kewajiban). Jangan menghitung ulang di klien; tampilkan angka server.
- Saldo tersedia Pocket: Alokasi belum terpakai = saldo rekening − total alokasi Pocket. Rekening ber-Pocket melebihi saldo = *overallocated* (tampilkan peringatan, jangan otomatis mengurangi).
- Jenis transaksi (`kind`): `income`, `expense`, `transfer_in`, `transfer_out`, `debt_in`, `debt_out`, `debt_repay`, `debt_collect`. Tanda: masuk = +, keluar = −; selalu tampilkan tanda atau ikon, bukan hanya warna.
- Aturan lengkap: `CLAUDE.md` dan kode di `db/migrations`.

## 8. Gemini dan BYOK
- Keputusan produk: **BYOK** (kunci Gemini milik pengguna). **Belum diimplementasikan di backend.** Endpoint `ai/*` sekarang memakai `GEMINI_API_KEY` milik server dan akan diganti pada Phase 5.
- Kontrak yang akan berlaku untuk iOS: kunci disimpan di Keychain perangkat; tidak ikut sinkronisasi data keuangan; hanya dikirim ke backend bila pengguna memilih mode "ingat di server" (terenkripsi, persetujuan eksplisit). Aplikasi harus berfungsi penuh tanpa AI.
- Hasil AI (teks/suara/foto) selalu berupa **draf** yang dikonfirmasi pengguna sebelum disimpan lewat `entries`.

## 9. Email bank, investasi, NFC
Belum ada di backend (Phase 8, 9). Untuk NFC, iOS memakai Core NFC dan mengirim hasil baca sebagai **draf penyesuaian saldo** yang dikonfirmasi pengguna; tidak ada penulisan kartu, top-up, atau pembayaran. Perlu iPhone fisik.

## 10. Token desain dan ikon
- Warna: `docs/design-tokens.json` (identik dengan `tailwind.config.ts`, dijaga tes). Buat Color Set terang/gelap dari berkas ini.
- Tipografi: SF Pro dengan angka tabular (`.monospacedDigit()`) untuk nominal.
- Ikon: `docs/icon-map.json` (Lucide → SF Symbols); tanda +/− dan ikon untuk status, bukan warna saja.

## 11. Aset merek
`public/brand/ios-app-icon-1024.png` (1024×1024, tanpa transparansi dan tanpa sudut membulat; iOS menerapkan mask sendiri). Sumber vektor: `public/brand/ios-app-icon.svg`, `logo-icon.svg`, `logo-mono.svg`.

## 12. Keterbatasan yang harus diketahui
Tidak ada kode Swift di repo ini dan tidak ada yang pernah dibangun/diuji di Xcode. Hal yang hanya bisa diuji di perangkat/Mac: build, simulator, Keychain, Core NFC, VisionKit, APNs, TestFlight.
