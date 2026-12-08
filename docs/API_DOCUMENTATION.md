# API

## Dasar
- Spesifikasi OpenAPI 3.1: `docs/openapi.json` (dibuat dari rute oleh `node scripts/gen-openapi.cjs`; tes `openapi.test.ts` gagal bila tidak sinkron).
- Semua rute ada di `/api/*`. `/api/v1/*` adalah alias yang dilayani rute yang sama (rewrite di `next.config.ts`); klien native memakai `/api/v1`.
- Format: JSON. Galat: `{ "error": "pesan", "code"?: "..." }` dengan status HTTP yang sesuai (400 validasi, 401 belum masuk, 403 izin, 409 konflik/duplikat, 429 terlalu banyak percobaan).
- Isolasi data: setiap request berjalan di satu transaksi sebagai `app_user` dengan RLS; ID pengguna tidak pernah diambil dari klien.
- Idempotensi: pembuatan transaksi/transfer/utang menerima `client_ref` (UUID). Mengirim ulang `client_ref` yang sama tidak membuat data ganda.

## Autentikasi
| Klien | Cara |
|---|---|
| Web/PWA | Cookie `sft_session` (HttpOnly, SameSite=Lax, Secure di produksi) lewat `POST /api/auth/login`. |
| iOS/native | `POST /api/v1/auth/token` `{email, password, device_name?}` → `{token, token_type:"Bearer", expires_at, refresh_token, refresh_expires_at, user}`. Token akses berumur 1 jam; perbarui dengan `POST /api/v1/auth/refresh` `{refresh_token}` (refresh token dirotasi; memakai ulang yang lama mencabut sesi). Kirim `Authorization: Bearer <token>`. Daftar/cabut perangkat: `GET/DELETE /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/{id}`. Tanpa cookie. |

- Token sesi berlaku 30 hari dan diperpanjang otomatis saat dipakai lewat separuh masa. Disimpan di server hanya sebagai hash SHA-256.
- Keluar: `POST /api/v1/auth/logout` dengan token yang sama; token langsung tidak berlaku.
- Penerbitan token memakai pembatas percobaan yang sama dengan login web (8 percobaan / 15 menit per email+IP).
- Klien native menyimpan token di Keychain. Permintaan ber-Bearer tidak dibawa otomatis oleh browser, jadi tidak terkena CSRF.
- OAuth 2.0 Authorization Code + PKCE untuk klien native: `GET /oauth/authorize` (halaman persetujuan), `POST /api/oauth/authorize` (cookie web), `POST /api/oauth/token` (`authorization_code` | `refresh_token`), `GET /.well-known/oauth-authorization-server`. Lihat `IOS_INTEGRATION_GUIDE.md`.

## Sinkronisasi inkremental
`GET /api/v1/sync?since=<nomor>&limit=<1..1000, bawaan 500>` mengembalikan perubahan data **ruang aktif** setelah `since` (0 = semuanya).

```json
{ "changes": [ { "op": "upsert", "table": "transactions", "id": "…", "seq": 1234, "data": { "…": "baris lengkap" } },
               { "op": "delete", "table": "transactions", "id": "…", "seq": 1240 } ],
  "cursor": 1240, "has_more": false, "server_time": "…", "retention_days": 180 }
```
- `seq` adalah nomor urut global yang naik pada setiap INSERT/UPDATE (kolom `sync_seq`, diisi trigger) dan pada penghapusan (tabel `sync_tombstones`).
- Klien menyimpan `cursor`, memintanya kembali sebagai `since`, dan mengulang selama `has_more`.
- Upsert idempoten (kunci `table`+`id`), aman diputar ulang. Tabel: accounts, categories, transactions, transfers, pockets, pocket_movements, pocket_schedules, cc_reservations, budgets, savings_goals, savings_movements, debts, debt_payments, bills, subscriptions. Saldo rekening/pocket/utang adalah turunan; klien menghitungnya dari baris ini, atau memakai `/api/ref` dan `/api/dashboard`.
- Tombstone disimpan 180 hari. Bila sinkronisasi terakhir lebih lama, lakukan sinkronisasi penuh (`since=0`).
- **Keterbatasan:** nomor diberikan saat penulisan, bukan saat commit. Dua transaksi yang bersamaan bisa ter-commit tidak berurutan dan satu perubahan terlewat sementara. Klien sebaiknya melakukan sinkronisasi penuh berkala (mis. harian).
- Kontrol bentrok ubah transaksi: `GET /api/v1/transactions/{id}` → `{id, version}`; kirim `if_version` pada `PATCH`. Bila baris sudah diubah perangkat lain → **409** (tidak menimpa). Tanpa `if_version` perilaku lama (tanpa kontrol). Versi = `updated_at` (tanpa migrasi); baru untuk transaksi pemasukan/pengeluaran.
- Penulisan dari klien tetap lewat rute biasa dan idempoten dengan `client_ref`. Penyuntingan bersamaan belum memakai deteksi versi (rencana: `if_version`), jadi saat ini penulisan terakhir yang menang untuk suntingan pada baris yang sama.

## Data kartu kredit
`GET/PUT /api/v1/accounts/{id}/card` (migrasi 0021): `{credit_limit?, statement_day?(1–31), due_day?(1–31), annual_fee?, interest_rate_pct?, status: active|blocked|closed, note?}`. Hanya untuk rekening bertipe `credit` (23514 bila bukan). Informasi saja: tidak memengaruhi saldo, laporan, atau kekayaan bersih; pemakaian limit = −saldo kartu (bila negatif), sisa = limit − pemakaian. Tabel `credit_card_details` ikut sinkronisasi dan cadangan.

## Kekayaan bersih
`GET /api/v1/net-worth` → `{ assets: {accounts, receivables, total}, liabilities: {credit_cards, borrowed, total}, net_worth }` (fungsi SQL `net_worth()`, migrasi 0018, hanya baca).
- Aset = saldo rekening non-kartu-kredit + kelebihan bayar kartu + piutang belum lunas. Kewajiban = tagihan kartu kredit (saldo negatif) + utang belum lunas.
- Pocket, tabungan, dan reservasi kartu kredit tidak ditambahkan (dananya sudah ada di saldo rekening). Transfer dan pembayaran kartu tidak mengubah hasilnya.
- Konsisten dengan dashboard: `net_worth = total_balance + piutang - utang`.
- Investasi (migrasi 0019): rekening bertipe `investment` dihitung pada **nilai pasar** posisi aktifnya (`investment_holdings`), atau pada saldo (modal) bila belum ada posisi. Respons memuat `assets.investments` dan `investment: {market_value, cost, unrealized}`. Untung/rugi belum terealisasi hanya memengaruhi kekayaan bersih (dashboard `total_balance` tetap menghitung modal), bukan laporan pemasukan/pengeluaran.

## Investasi
- Beli = transfer dari rekening kas ke rekening `investment`; jual = transfer kembali; dividen = pemasukan; biaya = pengeluaran. Tidak ada jenis transaksi baru.
- `GET /api/v1/investments` → `{ holdings[], accounts[], summary }`; `POST` `{account_id, name, asset_type, symbol?, units?, cost_basis, market_value, valued_at?, note?}`; `PATCH/DELETE /api/v1/investments/{id}`. Posisi hanya boleh pada rekening bertipe `investment` (galat 23514). - Transaksi aset (migrasi 0020): `GET/POST /api/v1/investments/{id}/trades` (`trade_type` buy|sell|dividend, `units`, `price`, `amount`, `fee`, `occurred_at`, `cash_account_id?`, `client_ref?` idempoten), `DELETE /api/v1/investment-trades/{id}` (ikut membatalkan transfer/pemasukan kas terkait). Modal memakai **rata-rata bergerak**: jual melepas modal = rata-rata × unit; untung terealisasi = (hasil − biaya) − modal dilepas; jual melebihi unit ditolak (23514). Dengan `cash_account_id`: beli = transfer kas→investasi (jumlah + biaya), jual = transfer investasi→kas (hasil − biaya), dividen = pemasukan kas; tanpa itu hanya pembukuan.
- Harga: `GET/POST /api/v1/investments/{id}/prices` `{price, as_of?}` (satu per tanggal); harga terbaru menetapkan `market_value = unit × harga`. Impor: `POST /api/v1/investments/import` `{account_id, rows[]}` (maks. 500, baris identik dilewati, semua-atau-tidak).
- Tabel `investment_holdings`, `investment_trades`, `investment_prices` ikut sinkronisasi (`/api/v1/sync`) dan cadangan.


## Refund
- `GET /api/v1/transactions/{id}/refunds` → `{refunds[], refunded, remaining}` untuk pengeluaran `{id}`.
- `POST /api/v1/transactions/{id}/refunds` `{amount, account_id?, occurred_at?, note?, client_ref?}` → `{id, transaction_id}`. Membuat pemasukan kas (kind `income`, tanpa kategori) ditautkan ke pengeluaran asal. Refund **bukan pemasukan** di laporan: menurunkan total pengeluaran dan terpakai anggaran kategori asal. Total refund ≤ nominal asal (400 bila melebihi).
- `PATCH /api/v1/refunds/{id}` `{amount, account_id, occurred_at, note?}`; `DELETE /api/v1/refunds/{id}`.
- `GET /api/v1/inbox` → `{items[], pending}` draf dari email/notifikasi bank (status `pending|accepted`). Item `accepted` diturunkan dari transaksi ber-`client_ref` = id item.
- `POST /api/v1/inbox` `{text, subject?, sender?}` → `{id, duplicate, status}`. Mengurai teks menjadi **draf** (bukan transaksi); 422 bila tak ada nominal. Isi yang disimpan hanya cuplikan dengan nomor panjang disamarkan.
- `GET /api/v1/inbox/connect` → `{gmail: {available, connected, email, status, last_sync_at}}` (tanpa token). `GET /inbox/connect/gmail` memulai OAuth (baca-saja); `DELETE /inbox/connect/gmail` memutuskan & mencabut izin; `POST /inbox/sync` membaca email bank 14 hari terakhir → draf (`created`, `scanned`).
- `PATCH /api/v1/inbox/{id}` `{status: "dismissed"|"pending"}`. Konfirmasi dilakukan klien lewat `POST /entries` dengan `source: "email"` dan `client_ref` = id item (idempoten).
- Pengeluaran yang punya refund tidak bisa dihapus (hapus refund dulu). `transaction_details.is_refund` menandai baris refund; PATCH `/transactions/{id}` ditolak untuk baris refund.
## Perubahan offline (kontrol versi)
- `GET /api/v1/transactions/{id}` → `{id, version, server:{amount, occurred_at, description}}`.
- `PATCH /api/v1/transactions/{id}` dan `DELETE /api/v1/transactions/{id}?if_version=<version>`: bila baris sudah diubah di perangkat lain → `409`. Klien (web: antrean IndexedDB; iOS: antrean lokal) menyimpan `version` yang dilihat pengguna, mengirim ulang saat online, dan pada 409/404 menampilkan pilihan "versi saya / versi server" (kirim ulang dengan `version` terbaru bila memilih versi saya).
