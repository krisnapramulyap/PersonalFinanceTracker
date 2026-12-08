import SwiftUI

/// Layar konfirmasi: tidak ada yang tersimpan sebelum pengguna menekan Simpan.
struct DraftReviewView: View {
    @Environment(Session.self) private var session
    let reference: ReferenceData
    var note: String? = nil
    var onSaved: ((TransactionDraft) -> Void)? = nil
    let onFinished: () -> Void

    @State private var drafts: [TransactionDraft]
    @State private var duplicates: Set<String> = []
    @State private var isSaving = false

    init(drafts: [TransactionDraft], reference: ReferenceData, note: String? = nil,
         onSaved: ((TransactionDraft) -> Void)? = nil, onFinished: @escaping () -> Void) {
        _drafts = State(initialValue: drafts)
        self.reference = reference
        self.note = note
        self.onSaved = onSaved
        self.onFinished = onFinished
    }

    var body: some View {
        Form {
            if let note {
                Section { Text(note).font(.footnote) }
            }
            ForEach($drafts) { $draft in
                Section {
                    fields($draft)
                } footer: {
                    if drafts.count > 1 {
                        Text("Transaksi \((drafts.firstIndex { $0.id == draft.id } ?? 0) + 1) dari \(drafts.count)")
                    }
                }
            }
        }
        .screenStyle()
        .navigationTitle("Periksa dulu")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button(drafts.count > 1 ? "Simpan semua" : "Simpan") { Task { await save() } }
                    .disabled(isSaving || drafts.isEmpty || drafts.contains { $0.problem != nil })
            }
        }
        .interactiveDismissDisabled(isSaving)
        .task { await findDuplicates() }
    }

    @ViewBuilder
    private func fields(_ draft: Binding<TransactionDraft>) -> some View {
        let value = draft.wrappedValue
        let accounts = reference.accounts.filter(\.active)
        Group {
            Picker("Jenis", selection: draft.kind) {
                ForEach(DraftKind.allCases, id: \.self) { Text($0.title).tag($0) }
            }
            .onChange(of: value.kind) {
                draft.wrappedValue.unresolved.remove("kind")
                if !reference.categories.contains(where: { $0.id == draft.wrappedValue.categoryId && $0.kind == draft.wrappedValue.kind.rawValue }) {
                    draft.wrappedValue.categoryId = nil
                }
            }
            MoneyField(title: String(localized: "Jumlah (Rp)"), text: draft.amountText)
            TextField("Keterangan", text: draft.note)
            Picker(value.kind == .transfer ? "Dari rekening" : "Rekening", selection: draft.accountId) {
                Text("Pilih").tag(String?.none)
                ForEach(accounts) { Text($0.name).tag(Optional($0.id)) }
            }
            .onChange(of: value.accountId) { draft.wrappedValue.unresolved.remove("accountId") }
            if value.kind == .transfer {
                Picker("Ke rekening", selection: draft.toAccountId) {
                    Text("Pilih").tag(String?.none)
                    ForEach(accounts) { Text($0.name).tag(Optional($0.id)) }
                }
                .onChange(of: value.toAccountId) { draft.wrappedValue.unresolved.remove("toAccountId") }
            }
            if value.kind.usesCategory {
                Picker("Kategori", selection: draft.categoryId) {
                    Text("Pilih").tag(String?.none)
                    ForEach(reference.categories.filter { $0.kind == value.kind.rawValue }.arranged) { Text(reference.categories.label($0)).tag(Optional($0.id)) }
                }
            }
            if value.kind.isDebt {
                TextField("Nama orang", text: draft.person)
            }
            DatePicker("Tanggal", selection: draft.date, in: ...Date.now)
        }
        .disabled(value.isLocked || isSaving)

        if !value.unresolved.isEmpty {
            Button("Sudah benar (\(Self.names(value.unresolved)) belum pasti)") {
                draft.wrappedValue.unresolved = []
            }
            .foregroundStyle(Theme.warning)
        }
        if duplicates.contains(value.id) {
            Label("Ada transaksi dengan nominal sama pada hari itu. Pastikan belum tercatat.", systemImage: "exclamationmark.triangle")
                .font(.footnote)
                .foregroundStyle(Theme.warning)
        }
        if let error = value.error {
            Text(error).font(.footnote).foregroundStyle(Theme.negative)
        } else if let problem = value.problem {
            Text(problem).font(.footnote).foregroundStyle(Theme.textSecondary)
        }
        if !value.isLocked {
            Button("Buang", role: .destructive) {
                drafts.removeAll { $0.id == value.id }
                if drafts.isEmpty { onFinished() }
            }
        }
    }

    private static func names(_ fields: Set<String>) -> String {
        let titles = ["kind": String(localized: "jenis"), "accountId": String(localized: "rekening"), "toAccountId": String(localized: "rekening tujuan")]
        return fields.sorted().map { titles[$0] ?? $0 }.joined(separator: ", ")
    }

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        var saved = false
        for id in drafts.map(\.id) {
            guard let index = drafts.firstIndex(where: { $0.id == id }), let request = drafts[index].request else { continue }
            let draft = drafts[index]
            do {
                _ = try await session.submit(request)
                onSaved?(draft)
                drafts.removeAll { $0.id == id }
                saved = true
            } catch let error as APIError {
                guard let index = drafts.firstIndex(where: { $0.id == id }) else { continue }
                drafts[index].isLocked = error.outcomeUnknown
                drafts[index].error = error.outcomeUnknown
                    ? String(localized: "Belum pasti tersimpan. Tekan Simpan lagi; tidak akan tercatat ganda.")
                    : error.localizedDescription
            } catch {
                break
            }
        }
        if saved { session.dataChanged() }
        if drafts.isEmpty { onFinished() }
    }

    private func findDuplicates() async {
        let calendar = Calendar.current
        for draft in drafts where draft.source != "voice" {
            guard let amount = draft.amount,
                  let end = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: draft.date)) else { continue }
            let query = ["from": calendar.startOfDay(for: draft.date).ISO8601Format(), "to": end.ISO8601Format(), "limit": "100"]
            let page: TransactionPage? = try? await session.call("GET", "transactions", query: query)
            if page?.rows.contains(where: { $0.amount == amount }) == true { duplicates.insert(draft.id) }
        }
    }
}
