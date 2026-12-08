# Arsitektur iOS (usulan)

## Prinsip
Satu backend, satu sumber kebenaran. iOS hanya bicara ke API HTTPS; tidak pernah ke database.
Angka keuangan dihitung server (SQL). Klien hanya menampilkan, dan menyimpan cache.

```
SwiftUI View → ViewModel (@Observable) → Repository (protokol)
                                          ├─ APIClient → /api/v1 → Postgres (RLS)
                                          └─ SwiftData (cache + antrean offline)
Keychain: token sesi, kunci Gemini mode perangkat
```

## Struktur folder
```
ios/SmartFinanceTracker/
  App/            titik masuk, navigasi, dependensi
  Core/           Networking, Authentication, Security, Persistence, Synchronization, DesignSystem
  Domain/         model & protokol repository
  Data/           DTO, implementasi repository
  Features/       Overview, Transactions, Accounts, Pockets, Planning, SmartInput, Investments, Settings
```
Kode yang ada dipindahkan bertahap, tidak ditulis ulang. `FinancialEngine` di klien dibatasi pada validasi form
dan pratinjau (mis. sisa alokasi Pocket); server tetap penentu.

## Teknis
- iOS 17+, tanpa pustaka pihak ketiga kecuali terpaksa.
- Uang: `Decimal`, tidak pernah `Double`.
- Zona waktu `Asia/Jakarta`, format IDR.
- Tes: XCTest untuk model, sesi, kunci aplikasi; repository dan antrean menyusul.

## Sinkronisasi (Phase 9)
- Tarik: `GET /sync?since=` per ruang; terapkan upsert & tombstone; ulang selama `has_more`.
- Nomor urut diberikan saat tulis, bukan saat commit: mundurkan cursor sedikit saat menarik ulang.
- Kirim: antrean lokal dengan `client_ref` tetap; ubah/hapus memakai `if_version`; 409 ditampilkan ke pengguna.
- Ganti ruang atau keluar akun: cache dipisah per ruang dan dihapus saat keluar.

## Desain UI/UX
- Gaya editorial tenang: angka besar sebagai hierarki, daftar datar, sedikit kartu, tanpa gradasi dekoratif.
- Warna (terang): latar `#F7F7F4`, permukaan `#FFFFFF`, teks `#20231F` / `#747871`, aksen `#47745D`,
  muted `#D9E4DA`, garis `#E5E7E2`, positif `#287A50`, negatif `#C44B4B`, peringatan `#B88632`; varian gelap setara.
- SF Pro, digit monospace, SF Symbols, Dynamic Type, VoiceOver; warna tidak menjadi satu-satunya penanda.
- 5 tab: Ringkasan, Transaksi, Rekening, Rencana, Lainnya + tombol tambah cepat.
- Teks UI Indonesia (Inggris menyusul lewat String Catalog).

## Keamanan & Gemini BYOK
- Token: akses dan refresh disimpan sebagai satu item Keychain (`ThisDeviceOnly`); refresh dilakukan satu per satu
  (pemakaian ulang token lama mencabut sesi). Kunci biometrik opsional.
- Mode **perangkat**: kunci Gemini di Keychain, dikirim per permintaan lewat header `x-ai-key` ke server kita,
  yang meneruskannya ke Google tanpa menyimpan (mode sesi yang sudah ada).
- Mode **tersinkron**: `PUT /ai/key`; disimpan terenkripsi AES-256-GCM (`user_ai_keys`), butuh `AI_KEY_VAULT_SECRET`;
  kunci tidak pernah dikembalikan ke klien.
- Kunci tidak masuk log, UserDefaults, cache, atau cadangan.
- Tanpa kunci pengguna, iOS **tidak memakai kunci server** (K2): aplikasi tidak mengirim permintaan AI tanpa kunci
  sendiri dan selalu mengirim `x-ai-byok: required`, sehingga server gagal tertutup (berlaku setelah di-deploy).
- Teks dan struk dibaca parser web yang sama, dijalankan di perangkat lewat JavaScriptCore; AI hanya cadangan.
- Semua hasil suara/foto/AI dikonfirmasi sebelum disimpan. OCR dan suara di perangkat (Vision, Speech) lebih dulu.
