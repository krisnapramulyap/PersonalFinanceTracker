import SwiftUI

struct AccountFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let account: Account?

    @State private var name = ""
    @State private var type = "bank"
    @State private var initialText = ""
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("Nama rekening", text: $name)
                Picker("Jenis", selection: $type) {
                    ForEach(Account.types, id: \.self) { Text(Account.title(of: $0)).tag($0) }
                }
                if account == nil {
                    MoneyField(title: String(localized: "Saldo awal (opsional)"), text: $initialText)
                }
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle(account == nil ? "Rekening baru" : "Ubah rekening")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear {
                name = account?.name ?? ""
                type = account?.type ?? "bank"
            }
        }
    }

    private func save() async {
        isBusy = true
        defer { isBusy = false }
        let trimmed = String(name.trimmingCharacters(in: .whitespaces).prefix(60))
        do {
            let _: OKResponse
            if let account {
                _ = try await session.call("PATCH", "accounts/\(account.id)",
                                           body: AccountChange(name: trimmed, type: type)) as OKResponse
            } else {
                _ = try await session.call("POST", "accounts", body: NewAccount(
                    name: trimmed, type: type, initialBalance: MoneyText.parse(initialText) ?? 0)) as OKResponse
            }
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}

struct AdjustBalanceView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let account: Account

    @State private var actualText = ""
    @State private var message: String?
    @State private var isBusy = false

    private var difference: Decimal? {
        MoneyText.parse(actualText).map { $0 - account.balance }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Saldo di aplikasi", value: Format.money(account.balance))
                    MoneyField(title: String(localized: "Saldo sebenarnya"), text: $actualText)
                    if let difference, difference != 0 {
                        LabeledContent("Selisih", value: (difference > 0 ? "+" : "−") + Format.money(abs(difference)))
                    }
                } footer: {
                    Text("Selisih dicatat sebagai koreksi saldo awal, bukan pemasukan atau pengeluaran.")
                }
                if let actual = MoneyText.parse(actualText), let pockets = account.pocketsTotal, pockets > actual {
                    Text("Alokasi Pocket akan melebihi saldo sebesar \(Format.money(pockets - actual)).")
                        .foregroundStyle(Theme.warning)
                }
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle("Sesuaikan saldo")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || difference == nil || difference == 0)
                }
            }
        }
    }

    private func save() async {
        guard let actual = MoneyText.parse(actualText) else { return }
        isBusy = true
        defer { isBusy = false }
        do {
            if try await session.adjustBalance(of: account, to: actual) {
                dismiss()
            } else {
                message = String(localized: "Saldo sudah berubah. Tutup layar ini, periksa saldo terbaru, lalu ulangi.")
            }
        } catch {
            message = error.localizedDescription
        }
    }
}
