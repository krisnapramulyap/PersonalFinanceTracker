import SwiftUI
import UniformTypeIdentifiers

/// Impor riwayat beli/jual/dividen dari CSV. Diurai di perangkat, diperiksa pengguna, baru dikirim.
struct InvestmentImportView: View {
    @Environment(Session.self) private var session
    let accounts: [Portfolio.Account]

    @State private var accountId = ""
    @State private var preview: ImportPreview?
    @State private var fileName = ""
    @State private var problem: String?
    @State private var isPicking = false

    private var canSave: Bool {
        guard let preview else { return false }
        return !accountId.isEmpty && !preview.rows.isEmpty && preview.rows.count <= ImportPreview.maxRows
    }

    var body: some View {
        PlanForm(title: String(localized: "Impor CSV"), canSave: canSave, isRetrySafe: true) {
            guard let preview else { return }
            let _: ImportOutcome = try await session.call("POST", "investments/import",
                                                          body: ImportRequest(accountId: accountId, rows: preview.rows))
        } fields: {
            Section {
                Picker("Rekening investasi", selection: $accountId) {
                    Text("Pilih").tag("")
                    ForEach(accounts) { Text($0.name).tag($0.id) }
                }
                Button(fileName.isEmpty ? String(localized: "Pilih berkas CSV") : fileName, systemImage: "doc") { isPicking = true }
            } footer: {
                Text("Baris judul: tanggal, jenis (beli/jual/dividen), nama, lalu unit, harga atau total, biaya, kode. Tidak ada uang yang dipindahkan; baris yang sudah pernah diimpor dilewati.")
            }
            if let problem {
                Text(problem).foregroundStyle(Theme.negative)
            }
            if let preview {
                if !preview.errors.isEmpty {
                    Section("Tidak ikut diimpor") {
                        ForEach(preview.errors.prefix(20), id: \.line) { error in
                            Text("Baris \(error.line): \(error.message)")
                        }
                        if preview.errors.count > 20 { Text("dan \(preview.errors.count - 20) lainnya") }
                    }
                }
                if preview.rows.count > ImportPreview.maxRows {
                    Text("Maksimal \(ImportPreview.maxRows) baris sekali impor; pecah berkasnya.").foregroundStyle(Theme.negative)
                }
                Section("\(preview.rows.count) baris akan diimpor") {
                    ForEach(Array(preview.rows.prefix(50).enumerated()), id: \.offset) { _, row in
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(Trade.title(row.type)) · \(row.name)")
                            Text([Format.day(isoDay: row.date),
                                  row.units.map { "\(MoneyText.string($0, decimals: 8)) unit" },
                                  row.amount.map(Format.money) ?? row.price.map { "@ \(Format.money($0))" }]
                                .compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                    if preview.rows.count > 50 { Text("dan \(preview.rows.count - 50) baris lainnya") }
                }
            }
        }
        .fileImporter(isPresented: $isPicking, allowedContentTypes: [.commaSeparatedText, .tabSeparatedText, .plainText]) { result in
            read(result)
        }
        .task {
            if accounts.count == 1 { accountId = accounts[0].id }
        }
    }

    private func read(_ result: Result<URL, Error>) {
        preview = nil
        problem = nil
        guard let url = try? result.get() else { return }
        let isScoped = url.startAccessingSecurityScopedResource()
        defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
        fileName = url.lastPathComponent
        guard let data = try? Data(contentsOf: url), data.count <= 1_000_000,
              let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1),
              let parsed = SmartParser.shared.investmentCSV(text) else {
            problem = String(localized: "Berkas tidak bisa dibaca (maksimal 1 MB).")
            return
        }
        preview = parsed
    }
}
