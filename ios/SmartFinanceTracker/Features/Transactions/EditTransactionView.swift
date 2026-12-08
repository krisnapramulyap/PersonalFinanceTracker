import SwiftUI

struct EditTransactionView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let transaction: Transaction
    /// nil bila versi tidak bisa diambil karena offline.
    let version: String?
    let onSaved: () -> Void

    @State private var reference: ReferenceData?
    @State private var amountText = ""
    @State private var accountId = ""
    @State private var categoryId = ""
    @State private var date = Date.now
    @State private var description = ""
    @State private var note = ""
    @State private var message: String?
    @State private var isBusy = false

    private var isValid: Bool {
        (MoneyText.parse(amountText) ?? 0) > 0 && !accountId.isEmpty && !categoryId.isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
                Picker("Rekening", selection: $accountId) {
                    ForEach(reference?.accounts ?? []) { Text($0.name).tag($0.id) }
                }
                Picker("Kategori", selection: $categoryId) {
                    Text("Pilih").tag("")
                    ForEach((reference?.categories.filter { $0.kind == transaction.kind.rawValue } ?? []).arranged) {
                        Text(reference?.categories.label($0) ?? $0.name).tag($0.id)
                    }
                }
                DatePicker("Tanggal", selection: $date)
                TextField("Keterangan", text: $description)
                TextField("Catatan", text: $note, axis: .vertical)
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle("Ubah transaksi")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || !isValid || reference == nil)
                }
            }
            .task { await load() }
        }
    }

    private func load() async {
        do {
            let data: ReferenceData
            do {
                data = try await session.call("GET", "ref", query: ["all": "1"])
            } catch APIError.network(_) {
                // Daftar lengkap belum tentu pernah tersimpan; daftar form biasa hampir selalu ada.
                data = try await session.call("GET", "ref")
            }
            reference = data
            amountText = MoneyText.string(transaction.amount)
            accountId = transaction.accountId ?? ""
            categoryId = transaction.categoryId ?? ""
            date = transaction.occurredAt
            description = transaction.description ?? ""
            note = transaction.note ?? ""
        } catch {
            message = error.localizedDescription
        }
    }

    private func save() async {
        guard let amount = MoneyText.parse(amountText) else { return }
        isBusy = true
        defer { isBusy = false }
        let fields = TransactionFields(
            accountId: accountId, categoryId: categoryId, amount: amount, occurredAt: date,
            description: description.isEmpty ? nil : String(description.prefix(200)),
            note: note.isEmpty ? nil : String(note.prefix(1000)), paymentMethod: transaction.paymentMethod)
        do {
            if let version {
                do {
                    let _: OKResponse = try await session.call("PATCH", "transactions/\(transaction.id)", body: TransactionUpdate(
                        accountId: accountId, categoryId: categoryId, amount: amount, occurredAt: date,
                        description: fields.description, note: fields.note,
                        paymentMethod: fields.paymentMethod, ifVersion: version))
                    session.dataChanged()
                } catch APIError.network(_) {
                    try session.queueChange(transaction, update: fields)
                }
            } else {
                try session.queueChange(transaction, update: fields)
                await session.flush()
            }
            dismiss()
            onSaved()
        } catch {
            message = error.localizedDescription
        }
    }
}
