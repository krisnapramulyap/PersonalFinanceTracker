import SwiftUI

/// Daftar rekening dan saldonya (dihitung server).
struct AccountsView: View {
    @Environment(Session.self) private var session
    @State private var accounts: [Account]?
    @State private var message: String?
    @State private var isAdding = false

    var body: some View {
        NavigationStack {
            List {
                if let message {
                    ErrorRow(message: message, retry: load)
                }
                if let accounts {
                    if accounts.isEmpty {
                        Text("Belum ada rekening. Tekan + di kanan atas.").foregroundStyle(Theme.textSecondary)
                    }
                    let active = accounts.filter(\.active)
                    section(String(localized: "Saldo likuid"), active.filter(\.isLiquid))
                    section(String(localized: "Kartu kredit"), active.filter { $0.type == "credit" })
                    section(String(localized: "Investasi (modal)"), active.filter { $0.type == "investment" })
                    section(String(localized: "Nonaktif"), accounts.filter { !$0.active }, showsTotal: false)
                } else if message == nil {
                    ProgressView()
                }
            }
            .navigationTitle("Rekening")
            .screenStyle()
            .quickAdd()
            .toolbar {
                Button("Rekening baru") { isAdding = true }
            }
            .sheet(isPresented: $isAdding) { AccountFormView(account: nil) }
            .refreshable { await load() }
            .task(id: session.dataVersion) { await load() }
        }
    }

    @ViewBuilder
    private func section(_ title: String, _ items: [Account], showsTotal: Bool = true) -> some View {
        if !items.isEmpty {
            Section {
                ForEach(items) { account in
                    NavigationLink {
                        AccountDetailView(account: account)
                    } label: {
                        AmountRow {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(account.name)
                                Text(subtitle(account))
                                    .font(.caption)
                                    .foregroundStyle(Theme.textSecondary)
                            }
                        } amount: {
                            Text(Format.money(account.balance))
                                .foregroundStyle(account.balance < 0 ? Theme.negative : Color.primary)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            } header: {
                HStack {
                    Text(title)
                    Spacer()
                    if showsTotal {
                        Text(Format.money(items.reduce(0) { $0 + $1.balance }))
                            .monospacedDigit()
                            .lineLimit(1)
                            .minimumScaleFactor(0.5)
                    }
                }
            }
        }
    }

    private func subtitle(_ account: Account) -> String {
        guard let pockets = account.pocketsTotal, pockets > 0, let free = account.unallocated else {
            return account.typeTitle
        }
        return String(localized: "\(account.typeTitle) · belum dialokasikan \(Format.money(free))")
    }

    private func load() async {
        do {
            let reference: ReferenceData = try await session.call("GET", "ref", query: ["all": "1"])
            accounts = reference.accounts
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}
