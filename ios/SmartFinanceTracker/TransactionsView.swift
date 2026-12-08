import SwiftUI

struct TransactionsView: View {
    @Environment(Session.self) private var session
    @State private var rows: [Transaction] = []
    @State private var total = 0
    @State private var kind = "all"
    @State private var search = ""
    @State private var message: String?
    @State private var isAdding = false
    @State private var pendingDelete: Transaction?

    private struct Filter: Equatable {
        let kind: String
        let search: String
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
                    TransactionRow(transaction: transaction)
                        .swipeActions {
                            Button("Hapus", systemImage: "trash") { pendingDelete = transaction }
                                .tint(.red)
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
            .task(id: Filter(kind: kind, search: search, version: session.dataVersion)) {
                // Jeda singkat agar pencarian tidak mengirim request per huruf.
                guard (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
                await load(reset: true)
            }
            .toolbar {
                Button("Tambah", systemImage: "plus") { isAdding = true }
            }
            .sheet(isPresented: $isAdding) { EntryFormView() }
            .confirmationDialog("Hapus transaksi ini?", isPresented: isConfirming, titleVisibility: .visible,
                                presenting: pendingDelete) { transaction in
                Button("Hapus", role: .destructive) { Task { await delete(transaction) } }
            } message: { transaction in
                Text("\(transaction.title) · \(Format.money(transaction.amount))"
                     + (transaction.kind.isTransfer ? "\nTransfer dihapus beserta pasangannya." : ""))
            }
        }
    }

    private var isConfirming: Binding<Bool> {
        Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } })
    }

    private func load(reset: Bool) async {
        var query = ["kind": kind, "offset": String(reset ? 0 : rows.count), "limit": "40"]
        if !search.isEmpty { query["q"] = String(search.prefix(100)) }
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

    private func delete(_ transaction: Transaction) async {
        do {
            let _: OKResponse = try await session.call("DELETE", "transactions/\(transaction.id)")
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
