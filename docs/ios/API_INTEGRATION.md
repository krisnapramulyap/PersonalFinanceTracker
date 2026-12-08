# Kontrak API untuk iOS

Acuan lengkap: `docs/openapi.json` di `main` (96 path). Dokumen ini hanya aturan yang dipakai klien.
Basis: `https://<server>/api/v1`. JSON snake_case. Galat: `{"error": "...", "code"?: "..."}`.

## Sesi
| Panggilan | Isi |
|---|---|
| `POST /auth/token` | `{email,password,device_name?}` → access (60 mnt) + `refresh_token` (60 hari) |
| `POST /auth/refresh` | `{refresh_token}` → pasangan baru; lama hangus. `refresh_reuse`/`refresh_invalid` → masuk lagi |
| `GET/DELETE /auth/sessions[/{id}]` | daftar & cabut perangkat |
| `POST /auth/logout`, `GET /auth/me` | |

Login web (PKCE): `GET /.well-known/oauth-authorization-server` → `/oauth/authorize` → `POST /oauth/token`,
client `smart-finance-ios`, redirect `smartfinancetracker://oauth/callback`.

Header: `Authorization: Bearer <access>`. Klien native tidak mengirim `Origin`. Batas percobaan masuk: 8 per 15 menit.

## Aturan tulis
- `POST /entries` wajib `client_ref` (UUID) tetap per pencatatan; kirim ulang aman.
- `kind`: income, expense, transfer, debt_payable, debt_receivable, debt_repay, debt_collect.
- Pocket: `alloc_method` (direct/manual/unallocated), `alloc_pocket_id`, `alloc_overdraw`.
- Kartu kredit: `reserve[]`, `use_reservation_ids[]`, `dest_pocket_id`.
- `PATCH/DELETE /transactions/{id}` kirim `if_version` (dari `GET /transactions/{id}`) → 409 bila berubah.
- Ruang aktif disimpan di sesi: `GET /workspaces`, `POST /workspaces/switch`. Anggota bisa dibatasi "hanya lihat" (403).

## Per fitur
`/dashboard`, `/net-worth`, `/ref` · `/transactions*`, `/transactions/{id}/refunds` · `/accounts*`, `/accounts/{id}/card` ·
`/pockets*`, `/pocket-schedules*`, `/reservations*`, `/allocations/history` · `/budgets*`, `/savings*`, `/debts*`,
`/bills*`, `/subscriptions*` · `/reports`, `/insights`, `/export`, `/import/*`, `/backup*` · `/investments*` ·
`/attachments*` · `/ai/*` · `/sync` · `/push`, `/reminders*`

## Kotak masuk & Gmail (Phase 7)
`GET|POST /inbox` · `PATCH /inbox/{id}` · `GET /inbox/connect` · `POST /inbox/sync` (semuanya ruang aktif).
OAuth Gmail (`/inbox/connect/gmail`) hanya untuk browser web.
Lihat [EMAIL_INTEGRATION](../EMAIL_INTEGRATION.md).

## Tambahan server yang mungkin dibutuhkan (semuanya menambah, tidak mengubah)
| Kebutuhan | Phase |
|---|---|
| Login Google/Apple native (tukar ID token → sesi perangkat) | 1 |
| Hapus akun (wajib App Store bila aplikasi bisa mendaftar) | 1/10 |
| Mematikan fallback kunci Gemini server untuk klien native | 5 |
| Token APNs (push yang ada adalah Web Push) | 9 |
| Harga pasar otomatis (butuh penyedia berlisensi) | 8 |
