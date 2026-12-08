import SwiftUI

struct TransactionsView: View {
    @Environment(Session.self) private var session
    @State private var rows: [Transaction] = []
    @State private var total = 0
    @State private var kind = "all"
    @State private var search = ""
    @State private var message: String?
    @State private var accountId = ""
    @State private var categoryId = ""
    @State private var reference: ReferenceData?

    private struct Filter: Equatable {
        let kind: String
        let search: String
        let accountId: String
        let categoryId: String
        let version: Int
    }

    var body: some View {
        NavigationStack {
            List {
                Picker("Jenis", selection: $kind) {
                    Text("Semua").tag("all")
                    Text("Masuk").tag("income")
                    Text("Keluar").tag("expense")
                    Text("Transfer").tag("transfer")
                    Text("Utang").tag("debt")
                }
                .pickerStyle(.segmented)
                if let message {
                    ErrorRow(message: message) { await load(reset: true) }
                }
                ForEach(rows) { transaction in
                    NavigationLink {
                        TransactionDetailView(transaction: transaction)
                    } label: {
                        TransactionRow(transaction: transaction)
                    }
                }
                if rows.count < total {
                    Button("Muat lagi") { Task { await load(reset: false) } }
                }
                if rows.isEmpty && message == nil {
                    Text("Tidak ada transaksi.").foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Transaksi")
            .searchable(text: $search, prompt: "Cari keterangan")
            .refreshable { await load(reset: true) }
            .task(id: Filter(kind: kind, search: search, accountId: accountId, categoryId: categoryId,
                             version: session.dataVersion)) {
                // Jeda singkat agar pencarian tidak mengirim request per huruf.
                guard (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
                await load(reset: true)
            }
            .screenStyle()
            .quickAdd()
            .toolbar {
                Menu {
                    Picker("Rekening", selection: $accountId) {
                        Text("Semua rekening").tag("")
                        ForEach(reference?.accounts ?? []) { Text($0.name).tag($0.id) }
                    }
                    Picker("Kategori", selection: $categoryId) {
                        Text("Semua kategori").tag("")
                        ForEach((reference?.categories ?? []).arranged) { Text(reference?.categories.label($0) ?? $0.name).tag($0.id) }
                    }
                } label: {
                    Image(systemName: accountId.isEmpty && categoryId.isEmpty
                          ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                }
                .accessibilityLabel("Saring")
            }
            .task(id: session.dataVersion) {
                reference = try? await session.call("GET", "ref", query: ["all": "1"])
            }
        }
    }

    private func load(reset: Bool) async {
        var query = ["kind": kind, "offset": String(reset ? 0 : rows.count), "limit": "40"]
        if !search.isEmpty { query["q"] = String(search.prefix(100)) }
        if !accountId.isEmpty { query["account"] = accountId }
        if !categoryId.isEmpty { query["category"] = categoryId }
        do {
            let page: TransactionPage = try await session.call("GET", "transactions", query: query)
            try Task.checkCancellation()
            rows = reset ? page.rows : rows + page.rows
            total = page.total
            message = nil
        } catch is CancellationError {
        } catch {
            if !Task.isCancelled { message = error.localizedDescription }
        }
    }
}
