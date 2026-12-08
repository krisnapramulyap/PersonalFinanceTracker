# Skema Database & Kompatibilitas

Postgres, migrasi `db/migrations/0001`–`0024` di `main`. iOS tidak mengakses database langsung.

## Kelompok tabel (35)
- Identitas & akses: `users`, `profiles`, `sessions`, `user_identities`, `password_reset_tokens`, `auth_attempts`, `workspace_members`, `household_links`
- Inti: `accounts`, `categories`, `transactions`, `transfers`, `transaction_refunds`, `attachments`, `attachment_data`, `import_history`
- Alokasi: `pockets`, `pocket_movements`, `pocket_schedules`, `cc_reservations`, `credit_card_details`
- Rencana: `budgets`, `savings_goals`, `savings_movements`, `debts`, `debt_payments`, `bills`, `subscriptions`, `reminders`
- Investasi: `investment_holdings`, `investment_trades`, `investment_prices`
- Lain: `user_ai_keys`, `push_subscriptions`, `sync_tombstones`

## Sifat penting
- Uang `numeric(18,2)`. Server mengubah numeric menjadi float JavaScript sebelum dikirim JSON: aman untuk nilai
  rupiah wajar, tetapi klien harus langsung memakai `Decimal` dan tidak menghitung ulang saldo.
- RLS pada data pengguna; ruang bersama/bisnis adalah baris `users` tanpa login, akses lewat `workspace_members`.
- Saldo diturunkan dari transaksi (`account_balances`), tidak disimpan.
- Sinkronisasi: `sync_seq` + tombstone.

## Kompatibilitas dengan prompt
| Permintaan prompt | Keadaan | Perubahan skema |
|---|---|---|
| Rekening, transaksi, transfer, Pocket, anggaran, utang, tagihan, investasi, refund | ada | tidak |
| Pocket cadangan kartu kredit | berupa `cc_reservations`, bukan Pocket | tidak, bila K1 = pertahankan |
| Split, tag, subkategori | tidak ada | ya (menambah) |
| Siklus tagihan kartu, cicilan | hanya `credit_card_details` | ya |
| Pending/posted, multi-mata-uang | tidak ada | ya, berdampak ke semua hitungan |
| Kotak tinjau email, NFC, audit log | tidak ada | ya (tabel baru) |

Tidak ada migrasi yang dibuat atau dijalankan di Phase 0. Setiap migrasi produksi menunggu persetujuan Anda,
bersifat menambah, dan diuji dulu di database terpisah. Merge ke `main` yang membawa migrasi langsung
menerapkannya saat deploy produksi.
