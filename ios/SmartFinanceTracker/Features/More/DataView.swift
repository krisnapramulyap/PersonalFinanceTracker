import SwiftUI

/// Impor mutasi, riwayatnya, dan cadangan. Memulihkan cadangan hanya di web karena mengganti seluruh data.
struct DataView: View {
    @Environment(Session.self) private var session
    @State private var history: [ImportRecord] = []
    @State private var backup: URL?
    @State private var isImporting = false
    @State private var isPreparing = false
    @State private var cancelling: ImportRecord?
    @State private var message: String?
    @State private var tracking = TrackingState()

    var body: some View {
        Form {
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            if tracking.shows("import") {
                Section {
                    Button("Impor mutasi rekening", systemImage: "square.and.arrow.down") { isImporting = true }
                }
            }
            Section {
                if let backup {
                    ShareLink("Bagikan cadangan", item: backup)
                } else {
                    Button(isPreparing ? "Menyiapkan…" : "Siapkan cadangan (JSON)") { Task { await prepareBackup() } }
                        .disabled(isPreparing)
                }
            } header: {
                Text("Cadangan")
            } footer: {
                Text("Berisi seluruh data keuangan ruang aktif tanpa foto lampiran. Simpan di tempat yang hanya Anda bisa buka. Memulihkan cadangan dilakukan di web.")
            }
            if !history.isEmpty {
                Section("Riwayat impor") {
                    ForEach(history) { record in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(record.fileName)
                            Text("\(record.accountName ?? "—") · \(record.importedCount) masuk, \(record.skippedCount) dilewati · \(Format.day(record.createdAt))")
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                        .swipeActions {
                            Button("Batalkan", role: .destructive) { cancelling = record }
                        }
                    }
                }
            }
        }
        .screenStyle()
        .navigationTitle("Impor & cadangan")
        .sheet(isPresented: $isImporting) { StatementImportView() }
        .confirmationDialog("Batalkan impor ini?", isPresented: Binding(
            get: { cancelling != nil }, set: { if !$0 { cancelling = nil } }),
                            titleVisibility: .visible, presenting: cancelling) { record in
            Button("Hapus \(record.remaining) transaksi", role: .destructive) { Task { await cancel(record) } }
        } message: { record in
            Text("Semua transaksi dari \(record.fileName) dihapus.")
        }
        .task(id: session.dataVersion) {
            tracking = await TrackingState.load(session)
            await load()
        }
        .onDisappear {
            // Cadangan berisi data keuangan: jangan ditinggal di perangkat.
            if let backup { try? FileManager.default.removeItem(at: backup) }
            backup = nil
        }
    }

    private func load() async {
        do {
            let loaded: ImportHistory = try await session.call("GET", "import/history")
            history = loaded.rows
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func prepareBackup() async {
        isPreparing = true
        defer { isPreparing = false }
        do {
            let data = try await session.raw("GET", "backup")
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("cadangan-keuangan.json")
            try data.write(to: url, options: [.atomic, .completeFileProtection])
            backup = url
        } catch {
            message = error.localizedDescription
        }
    }

    private func cancel(_ record: ImportRecord) async {
        do {
            struct Removed: Decodable { let removed: Int }
            let _: Removed = try await session.call("DELETE", "import/\(record.id)")
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
