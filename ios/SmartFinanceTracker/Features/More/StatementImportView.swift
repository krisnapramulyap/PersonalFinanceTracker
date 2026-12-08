import SwiftUI
import UniformTypeIdentifiers

/// Mutasi dari CSV (diurai di perangkat) atau Excel (diubah jadi tabel oleh server). Diperiksa dulu, baru dikirim.
struct StatementImportView: View {
    @Environment(Session.self) private var session

    @State private var reference: ReferenceData?
    @State private var accountId = ""
    @State private var fileName = ""
    @State private var source: StatementSource?
    @State private var template = ""
    @State private var mapping: StatementMapping?
    @State private var statement: Statement?
    @State private var categories: [Int: String] = [:]
    @State private var excluded: Set<Int> = []
    @State private var duplicates: Set<Int> = []
    @State private var problem: String?
    @State private var isPicking = false

    private static let templates = [("", String(localized: "Deteksi otomatis")), ("bca", "BCA"), ("bni", "BNI"), ("mandiri", String(localized: "Mandiri")),
                                    ("ewallet", String(localized: "Dompet digital")), ("generic", String(localized: "Format umum"))]

    private var chosen: [ImportEntry] {
        (statement?.rows ?? []).enumerated().filter { !excluded.contains($0.offset) }.map { index, row in
            ImportEntry(date: row.date, kind: row.kind, amount: row.amount, description: String(row.description.prefix(300)),
                        categoryId: categories[index].flatMap { $0.isEmpty ? nil : $0 })
        }
    }

    var body: some View {
        PlanForm(title: String(localized: "Impor mutasi"),
                 canSave: !accountId.isEmpty && !chosen.isEmpty && chosen.count <= Statement.maxRows,
                 isRetrySafe: true) {
            struct Outcome: Decodable { let imported: Int }
            let _: Outcome = try await session.call("POST", "import/commit", body: ImportCommit(
                accountId: accountId, fileName: String(fileName.prefix(200)), tz: Format.timeZone.identifier, rows: chosen))
        } fields: {
            Section {
                Picker("Rekening", selection: $accountId) {
                    Text("Pilih").tag("")
                    ForEach(reference?.accounts.filter(\.active) ?? []) { Text($0.name).tag($0.id) }
                }
                Button(fileName.isEmpty ? String(localized: "Pilih berkas CSV atau Excel") : fileName, systemImage: "doc") { isPicking = true }
                    .disabled(reference == nil)
                if source != nil {
                    Picker("Format bank", selection: $template) {
                        ForEach(Self.templates, id: \.0) { Text($0.1).tag($0.0) }
                    }
                }
            } footer: {
                Text("Baris yang sudah pernah diimpor dilewati. Tidak ada uang yang dipindahkan.")
            }
            if let problem {
                Text(problem).foregroundStyle(Theme.negative)
            }
            if let statement {
                Section {
                    DisclosureGroup("Pemetaan kolom") {
                        column(String(localized: "Tanggal"), \.date, statement)
                        column(String(localized: "Keterangan"), \.description, statement)
                        column(String(localized: "Debit"), \.debit, statement)
                        column(String(localized: "Kredit"), \.credit, statement)
                        column(String(localized: "Nominal"), \.amount, statement)
                        column(String(localized: "Jenis"), \.type, statement)
                    }
                }
                if chosen.count > Statement.maxRows {
                    Text("Maksimal \(Statement.maxRows) baris sekali impor; pecah berkasnya.").foregroundStyle(Theme.negative)
                }
                Section("\(chosen.count) baris akan diimpor · \(statement.skipped) tidak terbaca") {
                    ForEach(Array(statement.rows.enumerated()), id: \.offset) { index, row in
                        self.row(index, row)
                    }
                }
            }
        }
        .fileImporter(isPresented: $isPicking,
                      allowedContentTypes: [.commaSeparatedText, .tabSeparatedText, .plainText,
                                            UTType(filenameExtension: "xlsx") ?? .spreadsheet]) { result in
            Task { await read(result) }
        }
        .onChange(of: template) { mapping = nil; parse() }
        .onChange(of: accountId) { Task { await checkDuplicates() } }
        .task {
            do {
                reference = try await session.call("GET", "ref")
            } catch {
                problem = error.localizedDescription
            }
        }
    }

    private func row(_ index: Int, _ row: Statement.Row) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Toggle(isOn: Binding(
                get: { !excluded.contains(index) },
                set: { if $0 { excluded.remove(index) } else { excluded.insert(index) } })) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.description.isEmpty ? String(localized: "Tanpa keterangan") : row.description).lineLimit(2)
                    Text("\(Format.day(isoDay: row.date)) · \(row.kind == "income" ? "+" : "−")\(Format.money(row.amount))")
                        .font(.caption).foregroundStyle(Theme.textSecondary)
                    if duplicates.contains(index) {
                        Text("Sudah pernah diimpor").font(.caption).foregroundStyle(Theme.warning)
                    }
                }
            }
            if !excluded.contains(index) {
                Picker("Kategori", selection: Binding(get: { categories[index] ?? "" }, set: { categories[index] = $0 })) {
                    Text("Tanpa kategori").tag("")
                    let list = (reference?.categories ?? []).filter { $0.kind == row.kind }
                    ForEach(list.arranged) { Text(list.label($0)).tag($0.id) }
                }
                .font(.footnote)
            }
        }
    }

    private func column(_ title: String, _ path: WritableKeyPath<StatementMapping, Int>, _ statement: Statement) -> some View {
        Picker(title, selection: Binding(
            get: { statement.mapping[keyPath: path] },
            set: { value in
                var changed = statement.mapping
                changed[keyPath: path] = value
                mapping = changed
                parse()
            })) {
            Text("Tidak ada").tag(-1)
            ForEach(Array(statement.columns.enumerated()), id: \.offset) { index, name in
                Text(name.isEmpty ? String(localized: "Kolom \(index + 1)") : name).tag(index)
            }
        }
    }

    private func read(_ result: Result<URL, Error>) async {
        statement = nil
        source = nil
        mapping = nil
        problem = nil
        guard let url = try? result.get() else { return }
        let isScoped = url.startAccessingSecurityScopedResource()
        defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
        fileName = url.lastPathComponent
        guard let data = try? Data(contentsOf: url), data.count <= 4_000_000 else {
            problem = String(localized: "Berkas tidak bisa dibuka atau lebih dari 4 MB.")
            return
        }
        if url.pathExtension.lowercased() == "xlsx" {
            do {
                struct Table: Decodable { let rows: [[String]]; let truncated: Bool }
                let answer = try await session.raw("POST", "import/parse", upload: (data, "application/octet-stream"))
                let table = try JSONCoding.decoder.decode(Table.self, from: answer)
                source = .table(table.rows)
                if table.truncated { problem = String(localized: "Hanya 5.000 baris pertama yang dibaca.") }
            } catch {
                problem = error.localizedDescription
                return
            }
        } else if let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) {
            source = .csv(text)
        }
        parse()
    }

    private func parse() {
        guard let source, let reference else { return }
        statement = SmartParser.shared.statement(source, template: template.isEmpty ? nil : template,
                                                 mapping: mapping, categories: reference.categories)
        categories = Dictionary(uniqueKeysWithValues: (statement?.rows ?? []).enumerated()
            .map { ($0.offset, $0.element.categoryId ?? "") })
        excluded = []
        duplicates = []
        if statement?.rows.isEmpty != false { problem = String(localized: "Tidak ada baris yang terbaca. Periksa format atau pemetaan kolom.") }
        else { Task { await checkDuplicates() } }
    }

    private func checkDuplicates() async {
        guard !accountId.isEmpty, let rows = statement?.rows, !rows.isEmpty, rows.count <= 5_000 else { return }
        struct Found: Decodable { let duplicates: [Bool] }
        do {
            let found: Found = try await session.call("POST", "import/check", body: ImportCheck(
                accountId: accountId,
                rows: rows.map { ImportEntry(date: $0.date, kind: $0.kind, amount: $0.amount, description: String($0.description.prefix(300))) }))
            duplicates = Set(found.duplicates.enumerated().filter(\.element).map(\.offset))
            excluded = duplicates
            problem = nil
        } catch {
            duplicates = []
            problem = String(localized: "Duplikat belum bisa diperiksa; server tetap melewati baris yang sama.")
        }
    }
}
