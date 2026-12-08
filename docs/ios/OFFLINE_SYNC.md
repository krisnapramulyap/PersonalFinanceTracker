# Offline & sinkronisasi

8 Desember 2026. Menggambarkan yang **ada sekarang**, lalu rencananya. Server tetap sumber kebenaran.

## Sekarang
### Data baca
`ref`, `dashboard`, `net-worth`, `transactions` (tanpa pencarian), dan `workspaces` disimpan setelah berhasil dibaca.
Bila jaringan gagal, salinan itu ditampilkan dan aplikasi menandai diri offline. Dihapus saat keluar atau ganti ruang.

### Antrean tulis
Hanya **transaksi baru** (`POST /entries`) yang diantre, setelah dikonfirmasi pengguna.
- `client_ref` tetap per transaksi, jadi kirim ulang tidak mencatat ganda.
- Dikirim berurutan saat aplikasi aktif kembali atau jaringan pulih. Tidak ada kerja di latar belakang.
- Yang ditolak server tetap disimpan beserta alasannya, tidak menahan yang lain, dan bisa dibuang pengguna.
- Antrean per akun dan mencatat ruangnya; hanya dikirim saat ruang itu aktif. Tetap ada setelah keluar.
- Bila antrean gagal ditulis ke disk, aplikasi melaporkan galat, bukan "tersimpan".

Berkas JSON di `Application Support/offline`, `completeFileProtection`, tidak ikut cadangan.

### Ubah/hapus pemasukan & pengeluaran
Antrean terpisah per akun (`changes-<user>.json`), satu perubahan per transaksi, menyimpan isian sebelum (`base`) dan sesudah.
Karena `PATCH` mengganti seluruh isian dan `GET /transactions/{id}` hanya memuat jumlah/tanggal/keterangan, sebelum
mengirim aplikasi menyegarkan salinan sinkronisasi lalu membandingkan **semua** isian dengan `base`:
- sama → dikirim dengan `if_version` terbaru; 409 diperiksa lagi pada pengiriman berikutnya;
- sudah sama dengan isian baru, atau sudah terhapus saat akan dihapus → dianggap selesai;
- berbeda → ditahan sebagai bentrok. Pengguna memilih "Pakai perubahan saya"/"Tetap hapus" atau membatalkan;
- diubah offline tetapi sudah dihapus di server → hanya bisa dibatalkan.

### Yang tidak diantre
Transfer, utang/piutang, refund, Pocket, penyisihan, target, tagihan, langganan (server belum punya kunci
idempotensi untuk ini — R13 di [API_REQUIREMENTS](API_REQUIREMENTS.md)).

## Sinkronisasi inkremental
`GET /sync?since=` ditarik saat aplikasi aktif, saat jaringan pulih, saat tarik-untuk-segarkan di Ringkasan, dan lewat
Lainnya → Sinkronkan sekarang.
- Disimpan di SwiftData per akun **dan** per ruang; folder terlindungi, tidak ikut cadangan, dihapus saat keluar.
- Semua halaman dikumpulkan dulu, lalu perubahan dan cursor disimpan sekaligus. Gagal di tengah = tidak ada yang berubah.
- Cursor dimundurkan 200 nomor, dan sinkronisasi penuh diulang tiap 24 jam (saran server).
- Salinan ruang yang aksesnya dicabut dibuang.
- Dipakai untuk riwayat dan pencarian transaksi saat offline, dan untuk memuat ulang layar bila data berubah di
  tempat lain. **Saldo dan total tidak dihitung dari salinan ini**; angka itu tetap dari server.

## Belum
- Lapisan repository/ViewModel terpisah (layar masih memanggil `Session`).
- Antrean tetap berkas JSON, belum dipindah ke SwiftData.
- Daftar riwayat tetap menampilkan isian lama sampai perubahan yang diantre terkirim.
- `POST /sync/operations` tidak ada di server. Tanpa kerja latar belakang.
