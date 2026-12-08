import SwiftUI
import Charts

struct OverviewView: View {
    @Environment(Session.self) private var session
    @State private var dashboard: Dashboard?
    @State private var netWorth: NetWorth?
    @State private var workspaces: WorkspaceState?
    @State private var accounts: [Account] = []
    @State private var message: String?

    var body: some View {
        NavigationStack {
            List {
                if let message {
                    ErrorRow(message: message, retry: load)
                }
                OfflineStatus()
                if let dashboard {
                    Section {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Saldo likuid")
                                .font(.subheadline)
                                .foregroundStyle(Theme.textSecondary)
                            Text(Format.money(accounts.liquidBalance))
                                .font(.largeTitle.weight(.semibold))
                                .monospacedDigit()
                                .minimumScaleFactor(0.6)
                                .lineLimit(1)
                            Text("Tanpa kartu kredit dan investasi")
                                .font(.caption)
                                .foregroundStyle(Theme.textSecondary)
                        }
                        .accessibilityElement(children: .combine)
                        if let netWorth {
                            NavigationLink {
                                NetWorthView(netWorth: netWorth)
                            } label: {
                                LabeledContent("Kekayaan bersih", value: Format.money(netWorth.netWorth))
                            }
                        }
                    }
                    Section("Bulan ini") {
                        LabeledContent("Pemasukan", value: "+" + Format.money(dashboard.income))
                        LabeledContent("Pengeluaran", value: "−" + Format.money(dashboard.expense))
                    }
                    if !dashboard.byCategory.isEmpty {
                        Section("Pengeluaran per kategori") {
                            Chart(dashboard.byCategory, id: \.name) { item in
                                BarMark(x: .value("Jumlah", NSDecimalNumber(decimal: item.total).doubleValue),
                                        y: .value("Kategori", item.name))
                            }
                            .chartXAxis(Privacy.shared.hidesAmounts ? .hidden : .automatic)
                            .frame(height: CGFloat(dashboard.byCategory.count) * 36 + 24)
                            ForEach(dashboard.byCategory, id: \.name) { item in
                                LabeledContent(item.name, value: Format.money(item.total))
                            }
                        }
                    }
                    Section("Transaksi terbaru") {
                        if dashboard.recent.isEmpty {
                            Text("Belum ada transaksi.").foregroundStyle(.secondary)
                        }
                        ForEach(dashboard.recent) { TransactionRow(transaction: $0) }
                    }
                } else if message == nil {
                    ProgressView()
                }
            }
            .navigationTitle("Ringkasan")
            .screenStyle()
            .quickAdd()
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { Privacy.shared.hidesAmounts.toggle() } label: {
                        Image(systemName: Privacy.shared.hidesAmounts ? "eye.slash" : "eye")
                    }
                    .accessibilityLabel(Privacy.shared.hidesAmounts ? "Tampilkan saldo" : "Sembunyikan saldo")
                }
                ToolbarItem(placement: .topBarTrailing) { WorkspaceMenu(state: workspaces) }
            }
            .refreshable {
                await session.flush()
                await session.sync()
                await load()
            }
            .task(id: session.dataVersion) { await load() }
        }
    }

    private func load() async {
        let calendar = Format.calendar
        guard let month = calendar.dateInterval(of: .month, for: .now) else { return }
        let formatter = ISO8601DateFormatter()
        do {
            let reference: ReferenceData = try await session.call("GET", "ref")
            accounts = reference.accounts
            dashboard = try await session.call("GET", "dashboard", query: [
                "start": formatter.string(from: month.start),
                "end": formatter.string(from: month.end),
                "tz": Format.timeZone.identifier,
            ])
            netWorth = try await session.call("GET", "net-worth")
            workspaces = try await session.call("GET", "workspaces")
            message = nil
            // Hanya angka segar dari server; salinan offline tidak diberi cap waktu baru.
            if let dashboard, !session.isOffline {
                session.widget?.publish(
                    WidgetSnapshot(balance: Format.money(accounts.liquidBalance), expense: Format.money(dashboard.expense),
                                   space: workspaces?.active.title ?? "", updatedAt: Date()),
                    allowed: UserDefaults.standard.bool(forKey: WidgetStore.optInKey) && !Privacy.shared.hidesAmounts)
            }
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}
