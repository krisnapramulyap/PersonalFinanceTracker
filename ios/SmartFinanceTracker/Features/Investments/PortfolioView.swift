import SwiftUI

struct PortfolioView: View {
    @Environment(Session.self) private var session
    @State private var portfolio: Portfolio?
    @State private var message: String?
    @State private var isAdding = false
    @State private var isImporting = false
    @State private var isRefreshing = false
    @State private var refreshNote: String?

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let portfolio {
                content(portfolio)
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Investasi")
        .screenStyle()
        .toolbar {
            Menu("Tambah", systemImage: "plus") {
                Button("Tambah investasi") { isAdding = true }
                Button("Impor CSV") { isImporting = true }
                    .disabled(portfolio?.accounts.isEmpty != false)
            }
            .disabled(portfolio == nil)
        }
        .sheet(isPresented: $isAdding) { AddInvestmentView(accounts: portfolio?.accounts ?? []) }
        .sheet(isPresented: $isImporting) { InvestmentImportView(accounts: portfolio?.accounts ?? []) }
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
    }

    @ViewBuilder private func content(_ portfolio: Portfolio) -> some View {
        if !portfolio.holdings.isEmpty {
            Section {
                LabeledContent("Nilai pasar", value: Format.money(portfolio.summary.marketValue))
                LabeledContent("Modal", value: Format.money(portfolio.summary.cost))
                GainRow(title: String(localized: "Belum terealisasi"), value: portfolio.summary.unrealized)
                GainRow(title: String(localized: "Terealisasi"), value: portfolio.summary.realized ?? 0)
                LabeledContent("Dividen", value: Format.money(portfolio.summary.dividends ?? 0))
            } footer: {
                Text("Emas, kripto, dan saham BEI bisa memakai harga otomatis; lainnya berasal dari isian Anda.")
            }
            if portfolio.holdings.contains(where: { $0.isActive && $0.externalSymbol != nil }) {
                Section {
                    Button("Perbarui harga otomatis") { Task { await refreshPrices() } }
                        .disabled(isRefreshing)
                } footer: {
                    Text(refreshNote ?? String(localized: "Sumber: Frankfurter; saham BEI dari IDX Edge; emas merek dari Emas API ID."))
                }
            }
            let slices = Portfolio.allocation(portfolio.holdings)
            if !slices.isEmpty {
                Section("Alokasi") {
                    ForEach(slices) { slice in
                        VStack(alignment: .leading, spacing: 4) {
                            LabeledContent(AssetType.title(slice.type),
                                           value: slice.share.formatted(.percent.precision(.fractionLength(0...1)).locale(Format.locale)))
                            ProgressView(value: slice.share).tint(Theme.accent).accessibilityHidden(true)
                        }
                    }
                }
            }
            Section("Aset") {
                ForEach(portfolio.holdings) { holding in
                    NavigationLink {
                        HoldingDetailView(holding: holding)
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            LabeledContent(holding.name, value: Format.money(holding.marketValue))
                            Text(holding.isActive ? "\(AssetType.title(holding.assetType)) · \(holding.accountName ?? "")" : "Diarsipkan")
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                }
            }
        } else {
            Section {
                Text("Belum ada aset.").foregroundStyle(Theme.textSecondary)
                Button("Tambah investasi") { isAdding = true }
            }
        }
    }

    private func refreshPrices() async {
        isRefreshing = true
        defer { isRefreshing = false }
        do {
            let result: PriceRefresh = try await session.call("POST", "investments/refresh")
            refreshNote = result.failed.isEmpty
                ? String(localized: "\(result.updated) harga diperbarui.")
                : String(localized: "Gagal mengambil harga: \(result.failed.joined(separator: ", ")).")
            session.dataChanged()
        } catch {
            refreshNote = error.localizedDescription
        }
    }

    private func load() async {
        do {
            portfolio = try await session.call("GET", "investments")
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}

/// Untung/rugi ditandai dengan kata, bukan warna saja.
struct GainRow: View {
    let title: String
    let value: Decimal
    var percent: Decimal? = nil

    var body: some View {
        LabeledContent(title) {
            Text(text)
                .monospacedDigit()
                .foregroundStyle(value > 0 ? Theme.positive : value < 0 ? Theme.negative : Theme.textSecondary)
        }
    }

    private var text: String {
        guard value != 0 else { return Format.money(0) }
        var text = (value > 0 ? String(localized: "Untung ") : String(localized: "Rugi ")) + Format.money(abs(value))
        if let percent { text += " (\(MoneyText.string(abs(percent)))%)" }
        return text
    }
}
