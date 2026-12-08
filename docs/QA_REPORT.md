# Laporan QA & keamanan (Phase 12)

Diperbarui bersama setiap PR. Bagian ini mencatat **apa yang sudah diuji otomatis** dan **apa yang belum/tidak bisa diuji** tanpa perangkat atau kredensial nyata.

## Diuji otomatis (CI: unit, SQL, e2e)
- **Aturan keuangan** (basis kas): transfer, Pocket, reservasi kartu kredit, pembayaran kartu, utang/piutang, investasi, refund, penyesuaian — tes SQL `financial_rules.sql`, tahap3–31, dan e2e terkait.
- **Isolasi data**: RLS + `FORCE RLS` pada semua tabel pengguna; tes SQL per tabel baru; e2e `tahap58` (pengguna B tidak dapat membaca/mengubah data A, `user_id` dari klien diabaikan, tanpa sesi 401, origin asing 403).
- **Aksesibilitas**: axe-core (WCAG 2 A/AA) pada 21 halaman, mode terang dan gelap, tanpa pelanggaran serius/kritis (`tahap53`), plus pemeriksaan gulir horizontal di lebar ponsel.
- **Offline/PWA**: service worker v5 (prompt pembaruan, Background Sync), antrean offline untuk catat/ubah/hapus, konflik `if_version` (`tahap38/39/52/55`).
- **Keamanan HTTP**: HSTS, `X-Frame-Options: DENY`, CSP dasar, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; pembatas percobaan login berbasis database; kode OAuth sekali pakai berhash; kunci Gemini terenkripsi AES-256-GCM (opsional) dan tidak pernah dicatat.
- **Kontrak API**: OpenAPI 3.1 dihasilkan dari rute dan dijaga tes paritas.

## Belum / tidak dapat diuji di lingkungan ini
- Perangkat nyata: iPhone/Android (PWA terpasang, safe-area, keyboard, push, kamera/OCR, suara), VoiceOver/TalkBack.
- Panggilan Gemini sungguhan (BYOK) dan konektor Gmail (diuji dengan Gmail tiruan; belum dengan akun nyata).
- Deploy produksi (tidak dilakukan tanpa persetujuan), performa dengan data besar di Postgres produksi.
- Audit keamanan pihak ketiga / pentest.

## Performa (otomatis)
- Tes SQL `tahap32`: dengan 50.000 transaksi, `dashboard_summary` (bulan & setahun), daftar transaksi terbaru, saldo rekening, kekayaan bersih, dan kemajuan anggaran tetap di bawah ambang 0,5–3 detik (terukur lokal ≈ jauh di bawah ambang).

## Catatan performa
- Laporan/dashboard dihitung di SQL (fungsi `dashboard_summary`, `pl_entries`); indeks per `(user_id, ...)` pada tabel besar.
- Daftar transaksi dipaginasi; sinkronisasi inkremental memakai `sync_seq`.
