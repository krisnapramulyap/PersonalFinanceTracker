import SwiftUI

/// Kerangka form simpan. Bila hasil kiriman tidak diketahui:
/// aman diulang (server idempoten lewat client_ref) = isian dikunci lalu boleh kirim ulang;
/// tidak aman = tombol Simpan mati dan pengguna diminta memeriksa daftar dulu.
struct PlanForm<Fields: View>: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let title: String
    let canSave: Bool
    var isRetrySafe = false
    let save: () async throws -> Void
    @ViewBuilder let fields: Fields

    @State private var message: String?
    @State private var isBusy = false
    @State private var isUnconfirmed = false

    var body: some View {
        NavigationStack {
            Form {
                Group { fields }.disabled(isUnconfirmed)
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Batal") {
                        if isUnconfirmed { session.dataChanged() }
                        dismiss()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await submit() } }
                        .disabled(isBusy || !canSave || (isUnconfirmed && !isRetrySafe))
                }
            }
        }
    }

    private func submit() async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await save()
            session.dataChanged()
            dismiss()
        } catch {
            isUnconfirmed = (error as? APIError)?.outcomeUnknown != false
            message = error.localizedDescription
            if isUnconfirmed {
                message! += isRetrySafe
                    ? String(localized: " Belum pasti tersimpan; tekan Simpan untuk mengirim ulang (tidak akan ganda).")
                    : String(localized: " Belum pasti tersimpan; tutup layar ini dan periksa daftarnya dulu.")
            }
        }
    }
}

/// Tanggal opsional (mis. jatuh tempo utang).
struct OptionalDatePicker: View {
    let title: String
    @Binding var isOn: Bool
    @Binding var date: Date

    var body: some View {
        Toggle(title, isOn: $isOn)
        if isOn {
            DatePicker("Tanggal", selection: $date, displayedComponents: .date)
                .environment(\.timeZone, Format.timeZone)
        }
    }
}
