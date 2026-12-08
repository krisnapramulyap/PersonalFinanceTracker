import Charts
import SwiftUI

/// Angka dihitung server; transfer dan utang tidak masuk pemasukan/pengeluaran.
struct ReportView: View {
    @Environment(Session.self) private var session
    @State private var period = ReportPeriod.thisMonth
    @State private var report: Report?
    @State private var prefs = PeriodPrefs()
    @State private var exported: URL?
    @State private var message: String?

    private struct Key: Equatable {
        let period: ReportPeriod
        let version: Int
    }

    var body: some View {
        List {
            Picker("Periode", selection: $period) {
                ForEach(ReportPeriod.allCases) { Text($0.title(payday: prefs.isPayday)).tag($0) }
            }
            if prefs.isPayday {
                Text(PeriodPrefs.text(period.range(now: .now, prefs: prefs)))
                    .font(.caption).foregroundStyle(Theme.textSecondary)
            }
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let report {
                Section {
                    LabeledContent("Pemasukan", value: Format.money(report.totals.income))
                    LabeledContent("Pengeluaran", value: Format.money(report.totals.expense))
                    LabeledContent("Selisih", value: Format.money(report.totals.net)).bold()
                    LabeledContent("Rata-rata keluar per hari", value: Format.money(report.totals.avgDailyExpense))
                }
                slices(String(localized: "Pengeluaran per kategori"), report.expenseByCategory, showsChart: true)
                slices(String(localized: "Pemasukan per kategori"), report.incomeByCategory, showsChart: false)
                Section("Per rekening") {
                    ForEach(report.byAccount) { account in
                        VStack(alignment: .leading) {
                            LabeledContent(account.name, value: Format.money(account.balance))
                            Text("Masuk \(Format.money(account.income)) · keluar \(Format.money(account.expense))")
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                }
                if !report.topExpenses.isEmpty {
                    Section("Pengeluaran terbesar") {
                        ForEach(report.topExpenses) { item in
                            LabeledContent(item.description.isEmpty ? Format.day(item.occurredAt) : item.description,
                                           value: Format.money(item.amount))
                        }
                    }
                }
                Section {
                    if let exported {
                        ShareLink("Bagikan \(exported.pathExtension.uppercased())", item: exported)
                        Button("Pilih format lain") { removeExport() }
                    } else {
                        Button("Siapkan ekspor CSV") { Task { await export("csv") } }
                        Button("Siapkan ekspor Excel") { Task { await export("xlsx") } }
                    }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Laporan")
        .screenStyle()
        .task(id: Key(period: period, version: session.dataVersion)) { await load() }
        .onDisappear { removeExport() }
    }

    @ViewBuilder
    private func slices(_ title: String, _ items: [Report.Slice], showsChart: Bool) -> some View {
        if !items.isEmpty {
            Section(title) {
                if showsChart {
                    Chart(items.prefix(6), id: \.name) { item in
                        BarMark(x: .value("Jumlah", NSDecimalNumber(decimal: item.total).doubleValue),
                                y: .value("Kategori", item.name))
                            .foregroundStyle(Theme.accent)
                    }
                    .chartXAxis(.hidden)
                    .frame(height: CGFloat(min(items.count, 6)) * 36)
                    .accessibilityHidden(true)
                }
                ForEach(items, id: \.name) { item in
                    LabeledContent("\(item.name) · \(Int(item.pct.rounded()))%", value: Format.money(item.total))
                }
            }
        }
    }

    private var query: [String: String] {
        let range = period.range(now: .now, prefs: prefs)
        return ["start": range.start.formatted(.iso8601), "end": range.end.formatted(.iso8601),
                "tz": Format.timeZone.identifier]
    }

    private func load() async {
        removeExport()
        prefs = await PeriodPrefs.load(session)
        do {
            let loaded: Report = try await session.call("GET", "reports", query: query)
            try Task.checkCancellation()
            report = loaded
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func export(_ format: String) async {
        do {
            let data = try await session.raw("GET", "export", query: query.merging(["format": format]) { $1 })
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("laporan-keuangan.\(format)")
            try data.write(to: url, options: [.atomic, .completeFileProtection])
            exported = url
        } catch {
            message = error.localizedDescription
        }
    }

    /// Berkas ekspor berisi data keuangan: jangan ditinggal di perangkat.
    private func removeExport() {
        if let exported { try? FileManager.default.removeItem(at: exported) }
        exported = nil
    }
}
