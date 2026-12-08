import SwiftUI

struct TransactionsView: View {
    @Environment(Session.self) private var session
    @State private var rows: [Transaction] = []
    @State private var total = 0
    @State private var kind = "all"
    @State private var search = ""
    @State private var message: String?
    /// Daftar berasal dari salinan di iPhone, bukan jawaban server.
    @State private var isLocal = false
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
                if isLocal {
                    Label("Tidak tersambung. Menampilkan salinan di iPhone.", systemImage: "wifi.slash")
                        .font(.footnote).foregroundStyle(Theme.warning)
                }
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

    @discardableResult
    private func showLocal() -> Bool {
        let local = session.localTransactions(TransactionFilter(kind: kind, accountId: accountId,
                                                                categoryId: categoryId, search: search))
        guard !local.isEmpty else { return false }
        rows = local
        total = local.count
        message = nil
        isLocal = true
        return true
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
            isLocal = false
            // Jawaban dari cache hanya halaman pertama; salinan sinkronisasi lebih lengkap.
            if session.isOffline { showLocal() }
        } catch is CancellationError {
        } catch APIError.network(let reason) {
            if !Task.isCancelled && !showLocal() { message = reason }
        } catch {
            if !Task.isCancelled { message = error.localizedDescription }
        }
    }
}
