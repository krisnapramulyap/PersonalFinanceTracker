import SwiftUI

/// Panduan menyalakan pencatatan dari notifikasi dan screenshot. Otomasinya hanya bisa dibuat pengguna di app Pintasan.
struct CaptureGuideView: View {
    var body: some View {
        List {
            Section {
                Link(destination: NotificationCapture.shortcutURL) {
                    Label("Pasang pintasan", systemImage: "square.and.arrow.down")
                }
                step(1, "Ketuk Pasang pintasan, lalu tambahkan di app Pintasan.")
                step(2, "Pastikan sakelar Automation menyala dan Notify mati.")
                step(3, "Sesuaikan daftar aplikasi: hanya bank dan dompet digital yang Anda pakai.")
            } header: {
                Text("Dari notifikasi bank")
            } footer: {
                Text("Notifikasi bernominal rupiah dikirim ke Kotak masuk dan menunggu Anda periksa. Pesan berisi kode OTP tidak dikirim. Perlu internet saat notifikasi masuk.")
            }
            Section {
                Link(destination: NotificationCapture.screenshotShortcutURL) {
                    Label("Pasang pintasan", systemImage: "square.and.arrow.down")
                }
                step(1, "Ketuk Pasang pintasan, lalu tambahkan di app Pintasan.")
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
