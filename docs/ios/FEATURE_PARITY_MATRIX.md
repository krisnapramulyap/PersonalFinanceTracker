# Matriks kesetaraan fitur (V2.0 §53)

8 Desember 2026. **API**: ✅ ada · ◐ sebagian · ✗ tidak ada.
**iOS**: ✅ dibangun · ◐ sebagian · ✗ belum.
**Uji**: U = tes unit · S = dilihat di Simulator dengan server tiruan · — = tidak ada.

Sebagian besar alur data sudah cocok dengan backend asli yang dijalankan lokal ([tes kontrak](TEST_PLAN.md));
**layar-layarnya belum diverifikasi penuh terhadap backend asli**, dan di akun asli hanya masuk serta membaca ringkasan
yang pernah dicoba. Kolom web berarti rutenya ada di repo.

| Fitur | API | iOS | Uji | Yang kurang di iOS |
|-------|-----|-----|-----|--------------------|
| Masuk, sesi, Face ID | ✅ | ◐ | U S | daftar, hapus akun (✗ API); login web belum diuji dengan Google asli |
| Space & Space bersama | ✅ | ✅ | U S | akun gabungan lama diatur di web; belum diuji dengan backend asli |
| Mode pelacakan | ✗ | ✗ | — | |
| Ringkasan | ✅ | ◐ | S | modul bisa diatur, pilih periode |
| Transaksi (catat, ubah, hapus, cari, filter, lampiran, refund) | ✅ | ✅ | U S | duplikat transfer |
| Tag, pecah transaksi | ✗ | ✗ | — | |
| Rekening & penyesuaian saldo | ✅ | ✅ | U S | |
| Kategori & subkategori | ✅ | ✅ | U S | ikon/warna |
| Transfer + biaya | ✅ | ✅ | U S | |
| Pocket, alokasi, jadwal | ✅ | ✅ | U S | |
| Kartu kredit, penyisihan, bayar | ◐ | ✅ | U S | cicilan, tagihan per siklus (✗ API) |
| Anggaran | ✅ | ✅ | U S | periode gajian, rollover, jatah harian; belum diuji dengan backend asli |
| Tabungan, utang/piutang | ✅ | ✅ | U S | |
| Tagihan & langganan | ✅ | ✅ | U S | |
| Aturan transaksi | ✗ | ✗ | — | |
| Input teks | ✅ | ✅ | U S | |
| Suara | ✅ | ✅ | U | belum diuji dengan suara asli |
| OCR struk | ✅ | ✅ | U S | pemindai kamera belum diuji; foto tidak dilampirkan |
| Share Extension | ✅ | ✗ | — | |
| Gemini BYOK & asisten | ✅ | ◐ | U S | percakapan; belum pernah memanggil Gemini asli |
| NFC | ◐ | ✗ | — | perlu perangkat |
| Email bank | ✅ | ◐ | U S | pengurai per bank; belum diuji Gmail asli |
| Investasi | ✅ | ✅ | U S | harga otomatis |
| Multi mata uang | ✗ | ✗ | — | |
| Split bill, WhatsApp, Telegram | ✗ | ✗ | — | |
| Laporan & ekspor | ✅ | ◐ | U S | CSV dan Excel; belum diuji dengan backend asli |
| Impor transaksi (csv/xlsx), cadangan | ✅ | ◐ | U S | pemilih berkas belum dicoba; pemulihan hanya di web |
| Antrean offline | ✅ | ◐ | U S | catatan baru, serta ubah/hapus pemasukan & pengeluaran |
| Sinkronisasi inkremental & konflik | ✅ | ◐ | U S | bentrok ditahan untuk diputuskan pengguna; belum diuji dengan backend asli |
| Notifikasi | ◐ | ◐ | U | anggaran, tabungan, push |
| Menu Bagikan (gambar/teks) | — | ◐ | U S | menu sistem belum dicoba; PDF belum |
| Widget, tautan dalam, iPad | — | ◐ | U S | widget belum dilihat di layar utama; budget/kartu/target belum di widget; iPad belum dilihat; Universal Links belum |
| Pintasan/Siri | — | ◐ | U | belum dicoba lewat Siri |
| Tampilan terang/gelap, sembunyikan saldo, haptik | — | ✅ | U S | haptik belum dirasakan di perangkat |
| Bahasa Inggris | — | ◐ | `LanguageTests` | widget, menu Bagikan, frasa Siri, pesan pembaca kalimat masih Indonesia |
