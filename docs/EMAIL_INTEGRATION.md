# Impor email bank (Gmail)

Notifikasi bank masuk ke **satu kotak masuk** (`inbox_items`), lalu diperiksa pengguna. Tidak ada yang tercatat
sebelum disimpan (`POST /entries`, `source` = `email`, `client_ref` = id item).

| | Web | iOS |
| --- | --- | --- |
| Tempel teks notifikasi | ya | ya |
| Menyambungkan / memutuskan Gmail | ya | tidak (tombol membuka halaman web) |
| Periksa email baru | ya | ya (`POST /inbox/sync`) |

Rancangan server (izin `gmail.readonly`, token terenkripsi, migrasi `0029_mail_connections.sql`) dan langkah
penyiapan Google: `DEPLOY_VERCEL.md` bagian "Sambungan Gmail". Endpoint: `API_DOCUMENTATION.md`.

Belum diverifikasi: sambungan dengan Google asli dan email bank asli. Pengurainya masih umum
(`src/lib/bank-email.ts`); penyempurnaan butuh contoh email yang nama, nomor rekening, saldo, dan referensinya sudah
disamarkan. Contoh asli jangan dikirim atau di-commit.
