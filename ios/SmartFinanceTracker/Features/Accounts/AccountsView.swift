import SwiftUI

/// Daftar rekening dan saldonya (dihitung server). Pengelolaan rekening menyusul di Phase 2.
struct AccountsView: View {
    @Environment(Session.self) private var session
    @State private var accounts: [Account]?
    @State private var message: String?

    var body: some View {
        NavigationStack {
            List {
                if let message {
                    ErrorRow(message: message, retry: load)
                }
                if let accounts {
                    if accounts.isEmpty {
                        Text("Belum ada rekening. Tambahkan lewat web.").foregroundStyle(Theme.textSecondary)
                    }
                    section("Saldo likuid", accounts.filter(\.isLiquid))
                    section("Kartu kredit", accounts.filter { $0.type == "credit" })
                    section("Investasi (modal)", accounts.filter { $0.type == "investment" })
                } else if message == nil {
                    ProgressView()
                }
            }
            .navigationTitle("Rekening")
            .screenStyle()
            .quickAdd()
            .refreshable { await load() }
            .task(id: session.dataVersion) { await load() }
        }
    }

    @ViewBuilder
    private func section(_ title: String, _ items: [Account]) -> some View {
        if !items.isEmpty {
            Section {
                ForEach(items) { account in
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(account.name)
                            Text(subtitle(account))
                                .font(.caption)
                                .foregroundStyle(Theme.textSecondary)
                        }
                        Spacer()
                        Text(Format.money(account.balance))
                            .monospacedDigit()
                            .foregroundStyle(account.balance < 0 ? Theme.negative : Color.primary)
                    }
                    .accessibilityElement(children: .combine)
                }
            } header: {
                HStack {
                    Text(title)
                    Spacer()
                    Text(Format.money(items.reduce(0) { $0 + $1.balance })).monospacedDigit()
                }
            }
        }
    }

    private func subtitle(_ account: Account) -> String {
        guard let pockets = account.pocketsTotal, pockets > 0, let free = account.unallocated else {
            return account.typeTitle
        }
        return "\(account.typeTitle) · belum dialokasikan \(Format.money(free))"
    }

    private func load() async {
        do {
            let reference: ReferenceData = try await session.call("GET", "ref")
            accounts = reference.accounts
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}
