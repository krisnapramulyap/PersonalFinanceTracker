# Offline & sinkronisasi

8 Desember 2026. Menggambarkan yang **ada sekarang**, lalu rencananya. Server tetap sumber kebenaran.

## Sekarang
### Data baca
`ref`, `dashboard`, `net-worth`, `transactions` (tanpa pencarian), dan `workspaces` disimpan setelah berhasil dibaca.
Bila jaringan gagal, salinan itu ditampilkan dan aplikasi menandai diri offline. Dihapus saat keluar atau ganti ruang.

### Antrean tulis
Hanya **transaksi baru** (`POST /entries`) yang diantre, setelah dikonfirmasi pengguna.
- `client_ref` tetap per transaksi, jadi kirim ulang tidak mencatat ganda.
- Dikirim berurutan saat aplikasi aktif kembali. Tidak ada kerja di latar belakang, dan belum ada pemicu saat
  jaringan pulih ketika aplikasi sedang terbuka.
- Yang ditolak server tetap disimpan beserta alasannya, tidak menahan yang lain, dan bisa dibuang pengguna.
- Antrean dipisah per akun (bukan per ruang) dan tetap ada setelah keluar.
- Bila antrean gagal ditulis ke disk, aplikasi melaporkan galat, bukan "tersimpan".

Berkas JSON di `Application Support/offline`, `completeFileProtection`, tidak ikut cadangan.

### Yang tidak diantre
Ubah/hapus (butuh `if_version` terbaru), Pocket, penyisihan, target, tagihan, langganan (server belum punya kunci
idempotensi untuk ini — R13 di [API_REQUIREMENTS](API_REQUIREMENTS.md)).

## Rencana (tahap D)
SwiftData per akun **dan** per ruang, lapisan repository, `GET /sync?since=`:
- terapkan upsert dan tombstone, ulang selama `has_more`;
- nomor urut diberikan saat tulis, bukan saat commit: mundurkan cursor sedikit saat menarik ulang;
- ubah/hapus memakai `if_version`; konflik 409 ditunjukkan ke pengguna, tidak ditimpa diam-diam;
- antrean JSON yang ada dipindahkan, bukan dibuang.
