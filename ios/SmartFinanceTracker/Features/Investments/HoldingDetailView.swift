import Charts
import SwiftUI

struct HoldingDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let holding: Holding

    @State private var latest: Holding?
    @State private var trades: [Trade]?
    @State private var prices: [PriceEntry]?
    @State private var message: String?
    @State private var isTrading = false
    @State private var isPricing = false
    @State private var isEditing = false
    @State private var isConfirmingDelete = false
    @State private var tradeToDelete: Trade?

    private var shown: Holding { latest ?? holding }

    var body: some View {
        List {
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            position
            actions
            history
            priceHistory
        }
        .navigationTitle(shown.name)
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .sheet(isPresented: $isTrading) { TradeFormView(holding: shown) }
        .sheet(isPresented: $isPricing) { PriceFormView(holding: shown) }
        .sheet(isPresented: $isEditing) { HoldingFormView(accounts: [], holding: shown) }
        .confirmationDialog("Hapus transaksi aset ini?", isPresented: Binding(
            get: { tradeToDelete != nil }, set: { if !$0 { tradeToDelete = nil } }),
                            titleVisibility: .visible, presenting: tradeToDelete) { trade in
            Button("Hapus", role: .destructive) { Task { await write("DELETE", "investment-trades/\(trade.id)", nil) } }
        } message: { trade in
            Text(trade.movedCash ? "Perpindahan kas atau pemasukan yang dibuat bersamanya ikut dibatalkan."
                                 : "Unit dan modal dihitung ulang.")
        }
        .task(id: session.dataVersion) { await load() }
    }

    private var position: some View {
        Section {
            LabeledContent("Nilai pasar", value: Format.money(shown.marketValue))
            LabeledContent("Modal", value: Format.money(shown.costBasis))
            GainRow(title: String(localized: "Belum terealisasi"), value: shown.gain, percent: shown.gainPct)
            GainRow(title: String(localized: "Terealisasi"), value: shown.realized ?? 0)
            LabeledContent("Dividen", value: Format.money(shown.dividends ?? 0))
            if let units = shown.units {
                LabeledContent("Unit", value: MoneyText.string(units, decimals: 8))
            }
            if let average = shown.averageCost {
                LabeledContent("Harga rata-rata", value: Format.money(average))
            }
            if let trades, !trades.isEmpty {
                LabeledContent("Total biaya", value: Format.money(trades.reduce(0) { $0 + $1.fee }))
            }
            LabeledContent("Rekening", value: shown.accountName ?? "-")
            if let symbol = shown.symbol, !symbol.isEmpty {
                LabeledContent("Kode", value: symbol)
            }
            if let note = shown.note, !note.isEmpty {
                Text(note)
            }
        } header: {
            Text(AssetType.title(shown.assetType))
        } footer: {
            if let prices {
                Text(ValueFreshness(holding: shown, hasPrices: !prices.isEmpty).text)
            }
        }
    }

    private var actions: some View {
        Section {
            Button("Catat beli, jual, atau dividen") { isTrading = true }
            if (shown.units ?? 0) > 0 {
                Button("Perbarui harga") { isPricing = true }
            }
            Button("Ubah") { isEditing = true }
            Button(shown.isActive ? "Arsipkan" : "Aktifkan lagi") {
                Task { await write("PATCH", "investments/\(holding.id)", HoldingActive(isActive: !shown.isActive)) }
            }
            Button("Hapus aset", role: .destructive) { isConfirmingDelete = true }
                .confirmationDialog("Hapus \(shown.name)?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                    Button("Hapus", role: .destructive) {
                        Task {
                            await write("DELETE", "investments/\(holding.id)", nil)
                            if message == nil { dismiss() }
                        }
                    }
                } message: {
                    Text("Riwayat beli/jual dan harga ikut terhapus. Perpindahan kas yang sudah tercatat tetap ada.")
                }
        }
    }

    @ViewBuilder private var history: some View {
        if let trades, !trades.isEmpty {
            Section("Riwayat") {
                ForEach(trades) { trade in
                    VStack(alignment: .leading, spacing: 2) {
                        LabeledContent(Trade.title(trade.tradeType), value: Format.money(trade.amount))
                        Text([Format.day(trade.occurredAt),
                              trade.units.map { "\(MoneyText.string($0, decimals: 8)) unit" },
                              trade.fee > 0 ? "biaya \(Format.money(trade.fee))" : nil,
                              trade.movedCash ? String(localized: "kas ikut bergerak") : nil]
                            .compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(Theme.textSecondary)
                    }
                    .swipeActions {
                        Button("Hapus", systemImage: "trash") { tradeToDelete = trade }.tint(.red)
                    }
                }
            }
        }
    }

    @ViewBuilder private var priceHistory: some View {
        if let prices, !prices.isEmpty {
            Section("Harga per unit") {
                if prices.count > 1 {
                    Chart(prices) { entry in
                        if let day = Format.date(isoDay: entry.asOf) {
                            LineMark(x: .value("Tanggal", day),
                                     y: .value("Harga", NSDecimalNumber(decimal: entry.price).doubleValue))
                                .foregroundStyle(Theme.accent)
                            PointMark(x: .value("Tanggal", day),
                                      y: .value("Harga", NSDecimalNumber(decimal: entry.price).doubleValue))
                                .foregroundStyle(Theme.accent)
                        }
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .chartYAxis(Privacy.shared.hidesAmounts ? .hidden : .automatic)
                    .environment(\.timeZone, Format.timeZone)
                    .frame(height: 160)
                }
                ForEach(prices.prefix(10)) { entry in
                    LabeledContent(Format.day(isoDay: entry.asOf), value: Format.money(entry.price))
                }
            }
        }
    }

    private func load() async {
        do {
            let portfolio: Portfolio = try await session.call("GET", "investments")
            let tradeList: TradeList = try await session.call("GET", "investments/\(holding.id)/trades")
            let priceList: PriceList = try await session.call("GET", "investments/\(holding.id)/prices")
            latest = portfolio.holdings.first { $0.id == holding.id }
            trades = tradeList.rows
            prices = priceList.rows
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func write(_ method: String, _ path: String, _ body: (any Encodable)?) async {
        do {
            let _: OKResponse = try await session.call(method, path, body: body)
            message = nil
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
