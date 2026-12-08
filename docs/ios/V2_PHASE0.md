# V2.0 — Phase 0: audit

8 Desember 2026. Spesifikasi: [IOS_MASTER_PROMPT](IOS_MASTER_PROMPT.md). Aplikasi iOS sudah ada
(`ios/`, 74 tes lulus), jadi V2.0 dikerjakan sebagai **penambahan**, bukan pembangunan ulang.

Dokumen lain Phase 0: [API_REQUIREMENTS](API_REQUIREMENTS.md) (endpoint ada & kurang),
[FEATURE_PARITY_MATRIX](FEATURE_PARITY_MATRIX.md), [NFC_COMPATIBILITY](NFC_COMPATIBILITY.md).

## Lingkungan
| Hal | Hasil |
|-----|-------|
| Xcode / Swift | 26.5 / 6.3.2 |
| Simulator | iOS 26.5, iPhone 17 dan beberapa iPad |
| Identitas tanda tangan | tidak ada (belum ada akun Apple Developer) |
| iPhone fisik | tidak ada |
| Disk kosong | ±200 MB — **berisiko menggagalkan build** |
| Produksi | hidup; rute terlindungi menjawab 401; masih versi lama (`inbox/connect` menjawab 405) |

## Arsitektur
Sekarang: SwiftUI, `@Observable`, `async/await`, folder `App / Core / Domain / Data / Features`, iOS 17,
tanpa dependensi pihak ketiga. `Session` menjadi pintu jaringan, autentikasi, dan antrean offline; layar memanggilnya
langsung.

Belum sesuai spesifikasi: lapisan repository dan ViewModel, SwiftData, Share Extension, Widget, target UI test.

Rencana: **tidak menulis ulang**. Repository + ViewModel diperkenalkan per fitur yang sedang disentuh, dimulai dari
transaksi saat sinkronisasi (`GET /sync`) dan SwiftData dipasang. Antrean berkas JSON yang ada dipindahkan, bukan
dibuang.

## Kontrak API
`docs/openapi.json` (spesifikasi menyebut `openapi.yaml`; yang ada JSON, dibuat dari kode): 105 path, 156 operasi,
75 dengan skema permintaan, hanya 2 skema komponen. Model Swift ditulis tangan; belum ada tes yang membandingkannya
dengan kontrak. Rencana: tes contoh respons per model dari server lokal di CI.

## Autentikasi
- Sekarang: email + kata sandi (`auth/token`), refresh token berotasi, daftar/cabut sesi, Keychain, kunci Face ID.
- Tersedia di server tetapi belum dipakai iOS: **OAuth 2.0 + PKCE** (`smartfinancetracker://oauth/callback`).
  Ini memberi login Google (dan kata sandi) lewat `ASWebAuthenticationSession` tanpa perubahan server.
- Tersedia: daftar akun dan lupa kata sandi.
- Belum ada di server: Sign in with Apple, hapus akun.
- Catatan App Store: login pihak ketiga (Google) umumnya mensyaratkan pilihan setara seperti Sign in with Apple;
  periksa ketentuan Apple terbaru sebelum rilis.

## Design system
Warna dari `docs/design-tokens.json` sudah menjadi Color Set terang/gelap; angka monospaced; SF Symbols mengikuti
`docs/icon-map.json`. Kurang: haptik, mode sembunyikan saldo, pilihan tampilan terang/gelap, tata letak iPad,
komponen status kosong/memuat/offline yang seragam, VoiceOver (belum diuji), bahasa Inggris.

## Kecocokan perhitungan keuangan
Server tetap penentu; iOS menampilkan angka server ([FINANCIAL_RULES](FINANCIAL_RULES.md)). Selisih terhadap §52:
- Aturan 1–17 sesuai dengan yang berjalan di server.
- §29–30: penyisihan memakai catatan `cc_reservations` (keputusan K1), bukan Pocket cadangan seperti contoh spesifikasi.
- §31: anggaran per bulan kalender. Periode gajian, rollover, dan jatah harian **tidak ada di server**.
- §40: skema punya kolom mata uang, tetapi tidak ada kurs maupun konversi.
- §18: tag dan pecah transaksi tidak ada di server.

## Izin & entitlement
| Kemampuan | Kebutuhan | Status |
|-----------|-----------|--------|
| Kamera, mikrofon, ucapan, Face ID | teks izin | sudah ada |
| Notifikasi lokal | izin saat dipakai | sudah ada |
| Share Extension, Widget | target baru + App Group | belum; perangkat fisik perlu penyediaan profil |
| NFC | entitlement tag reading, daftar AID, iPhone fisik | belum ([NFC_COMPATIBILITY](NFC_COMPATIBILITY.md)) |
| Universal Links | Associated Domains + berkas AASA di domain web | belum |
| Push | APNs + server pengirim | belum (server hanya Web Push) |
| Sign in with Apple | capability + dukungan server | belum |

Akun Apple Developer berbayar diperlukan untuk TestFlight dan App Store, dan hampir pasti untuk NFC, push, dan
Universal Links.

## Keamanan
Lihat [SECURITY](SECURITY.md). Tambahan yang diperlukan V2.0: cache SwiftData terisolasi per akun
**dan per ruang**; Share Extension hanya menaruh berkas di App Group (tanpa token); widget memakai ringkasan yang
bisa disembunyikan; tautan dalam divalidasi dan tetap butuh sesi.

## Selisih dengan spesifikasi
- §4: server mengirim uang sebagai angka JSON, bukan string desimal atau satuan terkecil; iOS membacanya ke `Decimal`.
- Warna spesifikasi sedikit berbeda dari `docs/design-tokens.json`; token web yang dipakai.
- Request ID: tersedia setelah [PR #86](https://github.com/krisnapramulyap/PersonalFinanceTracker/pull/86) (sisi web,
  juga menambah `docs/openapi.yaml`) digabung; iOS belum menyimpannya.
- Belum ada: `APIEndpoint`, `NetworkMonitor`, konfigurasi per lingkungan.

## Roadmap V2.0
Urutan mengikuti §54, hanya sisa pekerjaan. **S** = bisa di Simulator tanpa perubahan server.

| Tahap | Isi | Syarat |
|-------|-----|--------|
| A | Login web (PKCE/Google), lupa kata sandi — **selesai**; daftar menunggu hapus akun | S |
| B | Kelola Space: buat, undang, anggota, izin — **selesai** (server tiruan) | S |
| C | **Selesai**: sembunyikan saldo, haptik, duplikat transaksi, subkategori, riwayat penyesuaian | S |
| D | SwiftData + sinkronisasi `GET /sync`, status — **selesai**; lapisan repository ditunda | S |
| E | Widget tambah cepat, tautan dalam, iPad — **selesai**; Share Extension dan widget angka menyusul (App Group) | S (uji penuh butuh perangkat) |
| F | Impor/ekspor berkas (xlsx, JSON), jadwal Pocket, wawasan | S |
| G | Periode gajian, rollover, jatah harian | **perubahan server + migrasi** |
| H | Aturan transaksi, dasbor & mode pelacakan tersimpan, tag/pecah | **server + migrasi** |
| I | Mata uang asing, split bill, hapus akun | **server + migrasi** |
| J | WhatsApp/Telegram, Sign in with Apple, push | **server + akun/penyedia eksternal** |
| K | NFC | iPhone fisik + akun berbayar |
| L | Uji perangkat, aksesibilitas, TestFlight | perangkat + akun berbayar |

A–F tidak mengubah server atau database. G–J menunggu persetujuan eksplisit per tahap.
