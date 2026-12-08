import SwiftUI

/// Pocket satu rekening: alokasi dana yang sudah ada, bukan rekening atau aset baru.
struct PocketListView: View {
    @Environment(Session.self) private var session
    let accountId: String

    @State private var account: Account?
    @State private var pockets: [Pocket]?
    @State private var message: String?
    @State private var isAdding = false

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let account {
                Section {
                    LabeledContent("Saldo rekening", value: Format.money(account.balance))
                    LabeledContent("Di Pocket", value: Format.money(account.pocketsTotal ?? 0))
                    if let reserved = account.reservedTotal, reserved > 0 {
                        LabeledContent("Disisihkan untuk kartu", value: Format.money(reserved))
                    }
                    LabeledContent("Belum dialokasikan", value: Format.money(account.unallocated ?? 0))
                    if let over = account.overallocated, over > 0 {
                        Text("Alokasi melebihi saldo sebesar \(Format.money(over)). Kurangi alokasi salah satu Pocket.")
                            .foregroundStyle(Theme.warning)
                    }
                }
            }
            if let pockets {
                Section("Pocket") {
                    ForEach(pockets) { pocket in
                        NavigationLink {
                            PocketDetailView(pocket: pocket)
                        } label: {
                            PocketRow(pocket: pocket)
                        }
                    }
                    Button("Tambah Pocket", systemImage: "plus") { isAdding = true }
                }
            } else if message == nil {
                ProgressView()
            }
            if let account, pockets?.isEmpty == false {
                Section {
                    Picker("Metode bawaan", selection: Binding(
                        get: { account.defaultAllocMethod ?? "manual" },
                        set: { method in Task { await setDefault(method) } }
                    )) {
                        ForEach(AllocMethod.all, id: \.self) { Text(AllocMethod.title($0)).tag($0) }
                    }
                    .pickerStyle(.inline)
                    .labelsHidden()
                } header: {
                    Text("Metode bawaan saat belanja")
                } footer: {
                    Text("Bisa diganti pada setiap transaksi.")
                }
            }
        }
        .navigationTitle("Pocket")
        .screenStyle()
        .sheet(isPresented: $isAdding) { PocketFormView(accountId: accountId, pocket: nil) }
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
    }

    private func load() async {
        do {
            let detail: AccountDetail = try await session.call("GET", "accounts/\(accountId)")
            let list: PocketList = try await session.call("GET", "pockets", query: ["account": accountId])
            account = detail.account
            pockets = list.pockets
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func setDefault(_ method: String) async {
        do {
            let _: OKResponse = try await session.call("PATCH", "accounts/\(accountId)",
                                                       body: AccountChange(defaultAllocMethod: method))
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}

struct PocketRow: View {
    let pocket: Pocket

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            LabeledContent(pocket.name, value: Format.money(pocket.balance))
            if let target = pocket.targetAmount, target > 0 {
                ProgressView(value: min(1, max(0, NSDecimalNumber(decimal: pocket.balance / target).doubleValue)))
                Text("Target \(Format.money(target))").font(.caption).foregroundStyle(Theme.textSecondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

struct PocketFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let accountId: String
    let pocket: Pocket?

    @State private var name = ""
    @State private var targetText = ""
    @State private var initialText = ""
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("Nama Pocket", text: $name)
                MoneyField(title: String(localized: "Target (opsional)"), text: $targetText)
                if pocket == nil {
                    MoneyField(title: String(localized: "Alokasi awal (opsional)"), text: $initialText)
                }
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle(pocket == nil ? "Pocket baru" : "Ubah Pocket")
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
                name = pocket?.name ?? ""
                targetText = pocket?.targetAmount.map { MoneyText.string($0) } ?? ""
            }
        }
    }

    private func save() async {
        isBusy = true
        defer { isBusy = false }
        let trimmed = String(name.trimmingCharacters(in: .whitespaces).prefix(60))
        let target = MoneyText.parse(targetText).flatMap { $0 > 0 ? $0 : nil }
        do {
            if let pocket {
                _ = try await session.call("PATCH", "pockets/\(pocket.id)",
                                           body: PocketChange(name: trimmed, targetAmount: target)) as OKResponse
            } else {
                _ = try await session.call("POST", "pockets", body: NewPocket(
                    accountId: accountId, name: trimmed, targetAmount: target,
                    initialAmount: MoneyText.parse(initialText) ?? 0)) as OKResponse
            }
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}
