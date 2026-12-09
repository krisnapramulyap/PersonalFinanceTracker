import SwiftUI
import Charts

struct OverviewView: View {
    @Environment(Session.self) private var session
    @State private var dashboard: Dashboard?
    @State private var netWorth: NetWorth?
    @State private var workspaces: WorkspaceState?
    @State private var accounts: [Account] = []
    /// Terisi hanya bila akun memakai periode gajian.
    @State private var payPeriod: (start: Date, end: Date)?
    @State private var message: String?
    @State private var tracking = TrackingState()

    var body: some View {
        NavigationStack {
            List {
                if let message {
                    ErrorRow(message: message, retry: load)
                }
                OfflineStatus()
                if let dashboard {
                    Section {
                        BalanceCard(balance: accounts.liquidBalance, income: dashboard.income,
                                    expense: dashboard.expense,
                                    period: payPeriod == nil ? String(localized: "Bulan ini") : String(localized: "Periode gajian"),
                                    showsFlow: tracking.showsWidget("networth"))
                            .listRowInsets(EdgeInsets())
                            .listRowBackground(Color.clear)
                    }
                    if let netWorth, tracking.showsWidget("networth") {
                        Section {
                            NavigationLink {
                                NetWorthView(netWorth: netWorth)
                            } label: {
                                LabeledContent("Kekayaan bersih", value: Format.money(netWorth.netWorth))
                            }
                        }
                    }
                    if let payPeriod, tracking.showsWidget("networth") {
                        Text(PeriodPrefs.text(payPeriod)).font(.caption).foregroundStyle(Theme.textSecondary)
                            .listRowBackground(Color.clear)
                    }
                    ForEach(tracking.phoneOrder.filter(\.visible), id: \.id) { widget in
                        switch widget.id {
                        case "networth": EmptyView()
                        case "by_category": categorySection(dashboard)
                        default: recentSection(dashboard)
                        }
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

    @ViewBuilder
    private func categorySection(_ dashboard: Dashboard) -> some View {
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
    }

    @ViewBuilder
    private func recentSection(_ dashboard: Dashboard) -> some View {
        Section("Transaksi terbaru") {
            if dashboard.recent.isEmpty {
                Text("Belum ada transaksi.").foregroundStyle(.secondary)
            }
            ForEach(dashboard.recent) { TransactionRow(transaction: $0) }
        }
    }

    private func load() async {
        guard let month = Format.calendar.dateInterval(of: .month, for: .now) else { return }
        let period = await PeriodPrefs.load(session).range(now: .now)
        let range = period ?? (month.start, month.end)
        let prefs = await TrackingState.load(session)
        let formatter = ISO8601DateFormatter()
        do {
            let reference: ReferenceData = try await session.call("GET", "ref")
            accounts = reference.accounts
            dashboard = try await session.call("GET", "dashboard", query: [
                "start": formatter.string(from: range.start),
                "end": formatter.string(from: range.end),
                "tz": Format.timeZone.identifier,
            ])
            payPeriod = period
            tracking = prefs
            netWorth = try await session.call("GET", "net-worth")
            workspaces = try await session.call("GET", "workspaces")
            message = nil
            // Hanya angka segar dari server; salinan offline tidak diberi cap waktu baru.
            if let dashboard, !session.isOffline {
                session.widget?.publish(
                    WidgetSnapshot(balance: Format.money(accounts.liquidBalance), expense: Format.money(dashboard.expense),
                                   space: workspaces?.active.title ?? "", updatedAt: Date(), periodEnd: period?.end),
                    allowed: UserDefaults.standard.bool(forKey: WidgetStore.optInKey) && !Privacy.shared.hidesAmounts)
            }
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}

/// Kartu hijau di puncak Ringkasan: saldo likuid, arus periode, dan tombol catat cepat.
private struct BalanceCard: View {
    let balance: Decimal
    let income: Decimal
    let expense: Decimal
    let period: String
    let showsFlow: Bool
    @State private var entry: Entry?

    private enum Entry: String, Identifiable {
        case expense, income, sentence, receipt
        var id: String { rawValue }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 6) {
                Text("Saldo likuid").font(.subheadline).opacity(0.85)
                Text(Format.money(balance))
                    .font(.largeTitle.bold())
                    .monospacedDigit()
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                Text("Tanpa kartu kredit dan investasi").font(.caption).opacity(0.85)
            }
            .accessibilityElement(children: .combine)
            if showsFlow {
                VStack(alignment: .leading, spacing: 8) {
                    Text(period).font(.caption.weight(.semibold)).opacity(0.85)
                    HStack(spacing: 8) {
                        flow("Pemasukan", "+" + Format.money(income), icon: "arrow.down.left")
                        flow("Pengeluaran", "−" + Format.money(expense), icon: "arrow.up.right")
                    }
                }
            }
            HStack(spacing: 8) {
                action("Uang keluar", icon: "minus", .expense)
                action("Uang masuk", icon: "plus", .income)
                action("Bicara", icon: "mic", .sentence)
                action("Struk", icon: "doc.viewfinder", .receipt)
            }
        }
        .foregroundStyle(.white)
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.hero, in: RoundedRectangle(cornerRadius: 24))
        .sheet(item: $entry) { entry in
            switch entry {
            case .expense: EntryFormView()
            case .income: EntryFormView(preset: EntryPreset(kind: "income"))
            case .sentence: SmartInputView()
            case .receipt: ReceiptScanView()
            }
        }
    }

    private func flow(_ title: LocalizedStringKey, _ value: String, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 5) {
                Image(systemName: icon).accessibilityHidden(true)
                Text(title)
            }
            .font(.caption).opacity(0.85)
            Text(value).font(.subheadline.weight(.semibold)).monospacedDigit()
                .minimumScaleFactor(0.6).lineLimit(1)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 14))
        .accessibilityElement(children: .combine)
    }

    private func action(_ title: LocalizedStringKey, icon: String, _ target: Entry) -> some View {
        Button { entry = target } label: {
            VStack(spacing: 5) {
                Image(systemName: icon).font(.body.weight(.semibold)).frame(height: 20)
                Text(title).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .foregroundStyle(Theme.hero)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(.white, in: RoundedRectangle(cornerRadius: 14))
        }
        // Tanpa ini, satu sentuhan di baris List memicu semua tombol.
        .buttonStyle(.borderless)
    }
}
