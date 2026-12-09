import SwiftUI

/// Panduan menyalakan pencatatan dari notifikasi dan screenshot. Otomasinya hanya bisa dibuat pengguna di app Pintasan.
struct CaptureGuideView: View {
    var body: some View {
        List {
            Section {
                step(1, "Buka app Pintasan, pilih Otomasi, lalu buat otomasi baru.")
                step(2, "Pilih pemicu Notifikasi, lalu centang aplikasi bank dan dompet digital Anda saja.")
                step(3, "Tambahkan tindakan \"Catat dari notifikasi\" dan isi dengan masukan pintasan (isi notifikasi).")
                step(4, "Pilih Jalankan Segera, dan matikan Beri Tahu Saat Dijalankan.")
            } header: {
                Text("Dari notifikasi bank")
            } footer: {
                Text("Notifikasi bernominal rupiah dikirim ke Kotak masuk dan menunggu Anda periksa. Pesan berisi kode OTP tidak dikirim. Perlu internet saat notifikasi masuk.")
            }
            Section {
                step(1, "Buat pintasan berisi \"Ambil Tangkapan Layar\" lalu \"Catat dari screenshot\".")
                step(2, "Buka Pengaturan, Aksesibilitas, Sentuh, Ketuk Belakang.")
                step(3, "Pilih Ketuk Dua Kali, lalu pintasan tadi.")
            } header: {
                Text("Dari bukti di layar")
            } footer: {
                Text("Gambar dibaca di iPhone dan dibuka sebagai draf.")
            }
            Section {
                Link("Buka Pintasan", destination: URL(string: "shortcuts://")!)
            }
        }
        .screenStyle()
        .navigationTitle("Catat otomatis")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func step(_ number: Int, _ text: LocalizedStringKey) -> some View {
        Label { Text(text) } icon: { Image(systemName: "\(number).circle") }
    }
}
