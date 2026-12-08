import SwiftUI

struct EntryFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var reference: ReferenceData?
    @State private var kind = "expense"
    @State private var amountText = ""
    @State private var accountId = ""
    @State private var toAccountId = ""
    @State private var categoryId = ""
    @State private var date = Date.now
    @State private var note = ""
    @State private var message: String?
    @State private var isBusy = false
    /// Satu operasi = satu client_ref, dipakai lagi saat kirim ulang.
    @State private var clientRef = UUID().uuidString.lowercased()
    /// Terisi bila hasil pengiriman tidak diketahui; hanya isian yang sama yang boleh dikirim ulang.
    @State private var unconfirmed: EntryRequest?

    private var categories: [Category] {
        reference?.categories.filter { $0.kind == kind } ?? []
    }

    private var amount: Decimal? {
        guard let value = Decimal(string: amountText), value > 0 else { return nil }
        return value
    }

    private var isValid: Bool {
        guard amount != nil, !accountId.isEmpty else { return false }
        return kind == "transfer" ? !toAccountId.isEmpty && toAccountId != accountId : !categoryId.isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Picker("Jenis", selection: $kind) {
                        Text("Pengeluaran").tag("expense")
                        Text("Pemasukan").tag("income")
                        Text("Transfer").tag("transfer")
                    }
                    .pickerStyle(.segmented)
                    TextField("Jumlah (Rp)", text: $amountText)
                        .keyboardType(.numberPad)
                        .onChange(of: amountText) {
                            amountText = String(amountText.filter { "0123456789".contains($0) }.prefix(12))
                        }
                    accountPicker(kind == "transfer" ? "Dari rekening" : "Rekening", selection: $accountId)
                    if kind == "transfer" {
                        accountPicker("Ke rekening", selection: $toAccountId)
                    } else {
                        Picker("Kategori", selection: $categoryId) {
                            Text("Pilih").tag("")
                            ForEach(categories) { Text($0.name).tag($0.id) }
                        }
                    }
                    DatePicker("Tanggal", selection: $date)
                    TextField("Keterangan (opsional)", text: $note)
                }
                .disabled(unconfirmed != nil)

                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
                if unconfirmed != nil {
                    Text("Belum pasti tersimpan. Tekan Simpan untuk mengirim ulang (tidak akan ganda), atau Batal lalu periksa riwayat.")
                        .font(.footnote)
                }
            }
            .navigationTitle("Transaksi Baru")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Batal") {
                        if unconfirmed != nil { session.dataChanged() }
                        dismiss()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || !isValid)
                }
            }
            .onChange(of: kind) { categoryId = "" }
            .task { await loadReference() }
        }
    }

    private func accountPicker(_ title: String, selection: Binding<String>) -> some View {
        Picker(title, selection: selection) {
            Text("Pilih").tag("")
            ForEach(reference?.accounts ?? []) { Text($0.name).tag($0.id) }
        }
    }

    private func loadReference() async {
        do {
            let data: ReferenceData = try await session.call("GET", "ref")
            reference = data
            if accountId.isEmpty { accountId = data.accounts.first?.id ?? "" }
        } catch {
            message = error.localizedDescription
        }
    }

    private func save() async {
        guard let amount else { return }
        let entry = unconfirmed ?? EntryRequest(
            clientRef: clientRef,
            kind: kind,
            amount: amount,
            accountId: accountId,
            toAccountId: kind == "transfer" ? toAccountId : nil,
            categoryId: kind == "transfer" ? nil : categoryId,
            occurredAt: date,
            description: note.isEmpty ? nil : String(note.prefix(200))
        )
        isBusy = true
        defer { isBusy = false }
        do {
            let _: OKResponse = try await session.call("POST", "entries", body: entry)
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
            unconfirmed = (error as? APIError)?.outcomeUnknown == false ? nil : entry
        }
    }
}
