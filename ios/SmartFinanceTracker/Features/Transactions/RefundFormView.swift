import SwiftUI

struct RefundFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let original: Transaction
    let remaining: Decimal

    @State private var accounts: [Account] = []
    @State private var amountText = ""
    @State private var accountId = ""
    @State private var date = Date.now
    @State private var message: String?
    @State private var isBusy = false
    @State private var clientRef = UUID().uuidString.lowercased()
    /// Terisi bila hasil pengiriman tidak diketahui; isian dikunci agar kirim ulang sama persis.
    @State private var unconfirmed: RefundRequest?

    private var amount: Decimal? {
        guard let value = MoneyText.parse(amountText), value > 0, value <= remaining else { return nil }
        return value
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
                    Picker("Masuk ke rekening", selection: $accountId) {
                        ForEach(accounts) { Text($0.name).tag($0.id) }
                    }
                    DatePicker("Tanggal", selection: $date)
                } footer: {
                    Text("Maksimal \(Format.money(remaining)). Refund mengurangi pengeluaran, bukan menambah pemasukan.")
                }
                .disabled(unconfirmed != nil)
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle("Catat refund")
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
                        .disabled(isBusy || amount == nil || accountId.isEmpty)
                }
            }
            .task { await load() }
        }
    }

    private func load() async {
        do {
            let reference: ReferenceData = try await session.call("GET", "ref")
            accounts = reference.accounts
            accountId = accounts.first { $0.id == original.accountId }?.id ?? accounts.first?.id ?? ""
            amountText = MoneyText.string(remaining)
        } catch {
            message = error.localizedDescription
        }
    }

    private func save() async {
        guard let amount else { return }
        let request = unconfirmed ?? RefundRequest(amount: amount, accountId: accountId, occurredAt: date,
                                                   note: nil, clientRef: clientRef)
        isBusy = true
        defer { isBusy = false }
        do {
            let _: OKResponse = try await session.call("POST", "transactions/\(original.id)/refunds", body: request)
        } catch APIError.server(409, _) where unconfirmed != nil {
            // client_ref sudah ada: pengiriman pertama ternyata tersimpan.
        } catch {
            message = error.localizedDescription
            unconfirmed = (error as? APIError)?.outcomeUnknown == false ? nil : request
            return
        }
        session.dataChanged()
        dismiss()
    }
}
