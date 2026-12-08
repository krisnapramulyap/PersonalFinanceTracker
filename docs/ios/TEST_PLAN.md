# Rencana tes iOS

## Otomatis (`SmartFinanceTrackerTests`, XCTest)
Jaringan dipalsukan dengan `URLProtocol` (`Stub.swift`); Keychain, UserDefaults, dan berkas diganti versi memori atau
sementara. Mencakup klien API, sesi & refresh, login web PKCE, kunci aplikasi, model keuangan, Pocket, perencanaan,
input pintar, email, investasi, antrean offline.

```bash
xcodebuild -project ios/SmartFinanceTracker.xcodeproj -scheme SmartFinanceTracker -destination 'platform=iOS Simulator,name=iPhone 17' -parallel-testing-enabled NO test
```

CI repo **tidak** menjalankan tes iOS; hanya dijalankan di Mac. Perhitungan keuangan diuji di sisi server
(`npm run test:unit`, `db/tests/run_local.sh`, e2e), yang dijalankan CI.

## Tes kontrak terhadap backend asli (lokal)
`LiveContractTests` mendaftarkan akun uji, menulis data lewat model aplikasi, dan membacanya kembali, termasuk antrean
ubah/hapus offline. Dilewati kecuali alamat server **loopback** diberikan; tidak pernah menyentuh produksi.

Jalankan backend dengan database kosong (`node scripts/migrate.cjs`, `npx next build`, `npx next start -p 4600`), lalu
dari folder `ios/`:

```bash
TEST_RUNNER_SFT_LIVE_SERVER=http://127.0.0.1:4600 xcodebuild -project SmartFinanceTracker.xcodeproj -scheme SmartFinanceTracker -destination "platform=iOS Simulator,name=iPhone 17" -only-testing:SmartFinanceTrackerTests/LiveContractTests test
```

Belum dicakup: login web (PKCE/Google), perpanjangan token, unggah lampiran, AI, Gmail, dan tampilan layar.

## Manual di Simulator
Memakai salinan aplikasi terpisah (bundle id dan nama layanan Keychain berbeda) yang menunjuk server tiruan lokal,
supaya akun asli di aplikasi utama tidak tersentuh. Yang sudah dan belum dicek ada di [PROGRESS](PROGRESS.md).

## Belum ada
- Target UI test.
- Tes kontrak otomatis di CI (CI tidak menjalankan tes iOS).
- Perangkat fisik: Face ID, kamera, suara, notifikasi, Siri, NFC, VoiceOver, performa.
