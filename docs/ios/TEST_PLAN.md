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

## Manual di Simulator
Memakai salinan aplikasi terpisah (bundle id dan nama layanan Keychain berbeda) yang menunjuk server tiruan lokal,
supaya akun asli di aplikasi utama tidak tersentuh. Yang sudah dan belum dicek ada di [PROGRESS](PROGRESS.md).

## Belum ada
- Target UI test.
- Tes kontrak: contoh respons server lokal dicocokkan dengan model Swift.
- Uji terhadap backend asli untuk fitur tulis.
- Perangkat fisik: Face ID, kamera, suara, notifikasi, Siri, NFC, VoiceOver, performa.
