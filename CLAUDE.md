# Smart Finance Tracker: aturan proyek

- Bahasa balasan dan antarmuka: Indonesia (+ terjemahan Inggris lewat `src/i18n`).
- Jangan membangun ulang dari nol; jangan menghapus fitur/data; jangan ubah logika keuangan demi tampilan.
- Aturan keuangan (basis kas): transfer bukan pemasukan/pengeluaran; Pocket bukan aset tambahan; reservasi kartu kredit bukan pengeluaran; pembayaran kartu tidak dihitung dua kali; utang/piutang hanya menggerakkan kas; pembelian investasi bukan pengeluaran konsumsi. Uang memakai `numeric(18,2)`; saldo diturunkan dari transaksi, tidak disimpan.
- Isolasi data: setiap request berjalan sebagai `app_user` dengan RLS; jangan percaya `user_id` dari klien.
- Rahasia tidak boleh ditempel di chat atau repo; input suara/foto/teks selalu dikonfirmasi pengguna sebelum disimpan.
- Tidak ada langganan/Pro. AI: keputusan pengguna (prompt terbaru) = Gemini BYOK (kunci milik tiap pengguna, Phase 5); jangan pakai kunci developer sebagai kunci bersama dan jangan simpan kunci pengguna plaintext/di log/di localStorage. Sampai BYOK selesai, fitur AI yang ada masih memakai `GEMINI_API_KEY` server; aplikasi harus tetap berfungsi penuh tanpa AI.
- Lingkup saat ini: Web/PWA. Aplikasi iOS native TIDAK dibangun di pekerjaan ini (hanya kesiapan: API v1, sinkronisasi, token desain, panduan integrasi).
- Desain: lihat `docs/DESIGN_SYSTEM.md`; warna lewat token Tailwind.
- Tes: `npm run test:unit`, `bash db/tests/run_local.sh`, e2e `e2e/tahapN.cjs` (otomatis dijalankan CI). Tambah tes untuk setiap perubahan perilaku.
- Merge PR: otomatis (squash) hanya bila CI hijau penuh dan hasil sesuai yang disetujui pengguna (izin pengguna: "merged auto saja"); PR dengan migrasi skema produksi, atau yang menyimpang dari yang disetujui, tunggu persetujuan eksplisit.
