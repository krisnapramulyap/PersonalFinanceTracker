# Matriks paritas fitur (Web ↔ iOS)
Status: Planned · In progress · Implemented · Tested · Blocked · Unsupported. "Tested" = ada tes otomatis yang dijalankan; uji perangkat nyata belum dihitung. Kolom iOS dari `docs/ios/PROGRESS.md` (sesi lain) — belum diverifikasi ulang di sini.

| Fitur | Web | Catatan |
|---|---|---|
| Auth email/Google/reset/sesi/PKCE | Tested | Sign in with Apple: Planned |
| Rekening, penyesuaian saldo | Tested | `GET /accounts` tidak ada |
| Transaksi CRUD + `if_version` + idempoten | Tested | paginasi offset |
| Transfer, refund | Tested | |
| Pocket + 3 mode alokasi | Tested | |
| Kartu kredit + reservasi + pembayaran | Tested | |
| Utang/piutang, tabungan, tagihan, langganan | Tested | |
| Anggaran | Implemented | periode gajian + rollover + jatah harian: Tested (SQL tahap35, e2e tahap61) Anggaran, Dashboard, Transaksi, Laporan (e2e tahap62), Insight/konteks AI (e2e tahap63); push: Planned |
| Investasi manual + impor CSV | Tested | harga otomatis: Blocked (butuh penyedia/kunci) |
| Gemini BYOK + analis | Implemented | uji kunci nyata: Blocked (pengguna) |
| Input teks/suara/struk → draf konfirmasi | Tested | |
| Kotak masuk email + Gmail | Tested (mock) | produksi: menunggu pengguna |
| Offline/sinkron inkremental | In progress | modul non-transaksi belum |
| Space granular + undangan | In progress | perlu migrasi (persetujuan) |
| Mode pelacakan (Simple/Standard/Advanced), modul manual, dasbor widget (urut/sembunyi) | Tested (unit, SQL tahap36, e2e tahap64) | `GET/PATCH /api/preferences/tracking`; hanya keterlihatan menu/widget; filter per ruang/akun/Space: Planned |
| Aturan transaksi | Planned | |
| Multi-mata uang (kurs) | Planned | |
| Split bill | Done (web) | bagian Anda = pengeluaran, bagian teman = piutang |
| WhatsApp/Telegram | Planned | butuh akun/kunci platform |
| NFC e-money | Unsupported di web | hanya riwayat pindai dari iOS (Planned) |
| `openapi.yaml` | Tested | dihasilkan + tes sinkron |
