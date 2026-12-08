# Kebutuhan API (V2.0 §9)

Sumber: `src/app/api/**/route.ts` dan `docs/openapi.json`, 8 Desember 2026. Semua di bawah `/api/v1`.

## Usulan spesifikasi → yang sebenarnya ada
| Spesifikasi | Backend | Catatan |
|-------------|---------|---------|
| auth, me | `auth/*`, `auth/me`, `oauth/*` | tanpa Sign in with Apple dan hapus akun |
| spaces | `workspaces`, `.../members`, `.../respond`, `workspaces/switch` | ada |
| dashboard | `dashboard`, `net-worth`, `insights` | tanpa susunan modul tersimpan |
| accounts, categories | `accounts`, `categories`; daftar lewat `ref` | ada |
| transactions, transfers | `transactions`, `entries`, `transactions/{id}/refunds` | transfer lewat `entries` |
| transaction-drafts | `inbox` (untuk email/tempel) | draf lain hanya di perangkat |
| pockets, pocket-movements | `pockets*`, `allocations/history`, `pocket-schedules` | ada |
| credit-cards, reservations | `accounts/{id}/card`, `reservations` | tanpa tagihan per siklus/cicilan |
| budgets | `budgets`, `budgets/copy` | bulan kalender saja |
| savings, debts, receivables | `savings*`, `debts*` | piutang = jenis utang |
| bills, subscriptions | `bills*`, `subscriptions*` | ada |
| investment-* | `investments*`, `investment-trades/{id}` | harga manual |
| email-connections, imports | `inbox/connect*`, `inbox/sync`, `inbox` | Gmail |
| ai/* | `ai/key`, `ai/test`, `ai/parse`, `ai/receipt`, `ai/ask`, `ai/transcribe` | tanpa daftar model terpisah dan percakapan tersimpan |
| imports, exports, reports | `import/*`, `export` (csv/xlsx/json), `reports`, `backup*` | PDF dibuat di klien |
| sync/changes | `sync?since=` (15 tabel, tombstone 180 hari) | **belum dipakai iOS** |
| sync/operations | tidak ada | operasi dikirim satu per satu |

## Belum ada di backend
Setiap baris perlu persetujuan sebelum dikerjakan; sebagian besar butuh migrasi produksi.

| # | Kebutuhan | Dipakai | Isi minimum |
|---|-----------|---------|-------------|
| R1 | Periode keuangan, rollover | §31 | tanggal mulai periode per ruang; `budgets` menghitung per periode; sisa terbawa |
| R2 | Aturan transaksi | §35 | CRUD aturan, prioritas, uji, riwayat |
| R3 | Preferensi tampilan | §16–17 | mode pelacakan dan susunan modul per pengguna per ruang |
| R4 | Tag dan pecah transaksi | §18 | tabel dan kolom pada `transactions`/`entries` |
| R5 | Kurs & konversi | §40 | sumber kurs berlisensi, kurs historis per transaksi |
| R6 | Split bill | §43 | peserta, item, piutang turunan |
| R7 | Hapus akun | §13, §56 | `DELETE` akun beserta datanya, dengan konfirmasi ulang |
| R8 | Sign in with Apple | §13 | verifikasi token identitas Apple, penautan akun |
| R9 | Push APNs | §48 | daftar token perangkat, pengirim |
| R10 | WhatsApp/Telegram | §44 | penautan, webhook penyedia |
| R11 | Kartu NFC | §36 | daftar kartu dan riwayat pindai (penyesuaian saldo sudah ada) |
| R12 | Cicilan & tagihan kartu | §28 | siklus tagihan, cicilan |
| R13 | Idempotensi tambahan | §8 | `client_ref` pada alokasi Pocket, penyisihan, target, tagihan, langganan |

R13 kecil, tidak mengubah perhitungan, dan menutup celah yang sudah diketahui; disarankan paling dulu.
