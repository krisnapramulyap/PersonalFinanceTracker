# Roadmap iOS & Checklist

Tiap phase selesai bila: build `xcodebuild` lulus, tes lulus, dicek di Simulator (NFC: perangkat fisik),
dokumen diperbarui, dan di-commit.

## Phase 0 — Audit
- [x] Audit proyek, API, skema, aturan keuangan
- [x] Dokumen & rencana
- [ ] Persetujuan Anda (K1–K4)

## Phase 1 — Fondasi, desain, masuk
- [ ] Gabungkan `main` ke `feat/ios-app`
- [ ] Refresh token + `device_name`, daftar/cabut sesi (T1)
- [ ] Struktur folder Core/Domain/Data/Features
- [ ] Design system (warna, tipografi, komponen), mode gelap
- [ ] 5 tab + tambah cepat
- [ ] Kunci Face ID opsional
- [ ] Target XCTest

## Phase 2 — Keuangan inti
- [ ] Ringkasan, kekayaan bersih
- [ ] Rekening (tambah/ubah/nonaktif, penyesuaian saldo)
- [ ] Transaksi: filter, ubah dengan `if_version`, hapus, refund, lampiran
- [ ] Transfer + biaya admin
- [ ] Kategori

## Phase 3 — Pocket & kartu kredit
- [ ] Pocket, pindah dana, jadwal, 3 metode alokasi
- [ ] Detail kartu, penyisihan opsional, pembayaran
- [ ] Pemetaan 17 skenario uji

## Phase 4 — Perencanaan
- [ ] Anggaran, tabungan, utang/piutang, tagihan, langganan, laporan, pengingat

## Phase 5 — Input pintar & BYOK
- [ ] Suara (Speech), struk (Vision/VisionKit), teks, selalu dikonfirmasi
- [ ] Kunci Gemini: mode perangkat & tersinkron

## Phase 6 — NFC
- [ ] Uji coba baca kartu di iPhone fisik → lanjut atau tetap manual

## Phase 7 — Email bank
- [ ] OAuth Gmail, parser per bank, kotak tinjau, deteksi duplikat

## Phase 8 — Investasi
- [ ] Layar investasi; riset & pilih sumber harga

## Phase 9 — Offline, widget, pintasan
- [ ] SwiftData, antrean & konflik, WidgetKit, App Intents, notifikasi

## Phase 10 — Pengerasan & rilis
- [ ] Aksesibilitas, performa, tinjauan keamanan, hapus akun, privacy manifest, TestFlight
