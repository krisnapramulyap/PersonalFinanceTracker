# API

## Dasar
- Semua rute ada di `/api/*`. `/api/v1/*` adalah alias yang dilayani rute yang sama (rewrite di `next.config.ts`); klien native memakai `/api/v1`.
- Format: JSON. Galat: `{ "error": "pesan", "code"?: "..." }` dengan status HTTP yang sesuai (400 validasi, 401 belum masuk, 403 izin, 409 konflik/duplikat, 429 terlalu banyak percobaan).
- Isolasi data: setiap request berjalan di satu transaksi sebagai `app_user` dengan RLS; ID pengguna tidak pernah diambil dari klien.
- Idempotensi: pembuatan transaksi/transfer/utang menerima `client_ref` (UUID). Mengirim ulang `client_ref` yang sama tidak membuat data ganda.

## Autentikasi
| Klien | Cara |
|---|---|
| Web/PWA | Cookie `sft_session` (HttpOnly, SameSite=Lax, Secure di produksi) lewat `POST /api/auth/login`. |
| iOS/native | `POST /api/v1/auth/token` `{email, password}` → `{token, token_type:"Bearer", expires_at, user}`. Kirim `Authorization: Bearer <token>` pada setiap request. Tanpa cookie. |

- Token sesi berlaku 30 hari dan diperpanjang otomatis saat dipakai lewat separuh masa. Disimpan di server hanya sebagai hash SHA-256.
- Keluar: `POST /api/v1/auth/logout` dengan token yang sama; token langsung tidak berlaku.
- Penerbitan token memakai pembatas percobaan yang sama dengan login web (8 percobaan / 15 menit per email+IP).
- Klien native menyimpan token di Keychain. Permintaan ber-Bearer tidak dibawa otomatis oleh browser, jadi tidak terkena CSRF.
- Belum ada: refresh token terpisah, OIDC/PKCE, daftar dan cabut sesi per perangkat (rencana berikutnya).
