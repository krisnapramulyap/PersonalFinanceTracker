import SwiftUI

struct RulesView: View {
    @Environment(Session.self) private var session
    @State private var rules: [TransactionRule]?
    @State private var reference: ReferenceData?
    @State private var message: String?
    @State private var editing: Editing?

    private struct Editing: Identifiable {
        let id: String?
        var draft: RuleDraft
        var key: String { id ?? "baru" }
    }

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let rules {
                Section {
                    ForEach(rules) { rule in
                        Button { editing = Editing(id: rule.id, draft: RuleDraft(rule)) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(rule.name).foregroundStyle(Color.primary)
                                Text(summary(rule)).font(.caption).foregroundStyle(Theme.textSecondary)
                            }
                        }
                        .swipeActions {
                            Button("Hapus", systemImage: "trash") { Task { await delete(rule.id) } }.tint(.red)
                        }
                    }
                    Button("Tambah aturan", systemImage: "plus") { editing = Editing(id: nil, draft: RuleDraft()) }
                        .disabled(reference == nil)
                } footer: {
                    Text("Mengisi kategori atau rekening pada draf di Kotak masuk, misalnya teks \"gofood\" menjadi Makan. Anda tetap memeriksa sebelum menyimpan.")
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .screenStyle()
        .navigationTitle("Aturan otomatis")
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
        .sheet(item: Binding(get: { editing.map { Sheet(editing: $0) } }, set: { if $0 == nil { editing = nil } })) { sheet in
            if let reference {
                NavigationStack {
                    RuleForm(draft: sheet.editing.draft, reference: reference) { draft in
                        try await save(draft, id: sheet.editing.id)
                        editing = nil
                    }
                }
            }
        }
    }

    private struct Sheet: Identifiable {
        let editing: Editing
        var id: String { editing.key }
    }

    private func summary(_ rule: TransactionRule) -> String {
        let category = reference?.categories.first { $0.id == rule.setCategoryId }?.name
        let account = reference?.accounts.first { $0.id == rule.setAccountId }?.name
        let result = [category, account, rule.setNote].compactMap { $0 }.joined(separator: " · ")
        let condition = rule.matchText.map { "\"\($0)\"" }
        let text = [condition, result.isEmpty ? nil : "→ \(result)"].compactMap { $0 }.joined(separator: " ")
        return rule.isActive ? text : String(localized: "Nonaktif") + " · " + text
    }

    private func load() async {
        do {
            reference = try await session.call("GET", "ref")
            let list: RuleList = try await session.call("GET", "rules")
            rules = list.rules
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func save(_ draft: RuleDraft, id: String?) async throws {
        if let id {
            let _: OKResponse = try await session.call("PUT", "rules/\(id)", body: draft.cleaned)
        } else {
            let _: OKResponse = try await session.call("POST", "rules", body: draft.cleaned)
        }
        session.dataChanged()
    }

    private func delete(_ id: String) async {
        do {
            let _: OKResponse = try await session.call("DELETE", "rules/\(id)")
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct RuleForm: View {
    @State var draft: RuleDraft
    let reference: ReferenceData
    let save: (RuleDraft) async throws -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        Form {
            Section("Jika") {
                TextField("Teks mengandung, mis. gofood", text: Binding(
                    get: { draft.matchText ?? "" }, set: { draft.matchText = $0.isEmpty ? nil : $0 }))
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                Picker("Jenis", selection: $draft.matchKind) {
                    Text("Semua").tag(String?.none)
                    Text("Pengeluaran").tag(String?.some("expense"))
                    Text("Pemasukan").tag(String?.some("income"))
                }
                .onChange(of: draft.matchKind) {
                    if !categories.contains(where: { $0.id == draft.setCategoryId }) { draft.setCategoryId = nil }
                }
            }
            Section("Maka isi") {
                Picker("Kategori", selection: $draft.setCategoryId) {
                    Text("Tidak diubah").tag(String?.none)
                    ForEach(categories.arranged) { Text(categories.label($0)).tag(String?.some($0.id)) }
                }
                Picker("Rekening", selection: $draft.setAccountId) {
                    Text("Tidak diubah").tag(String?.none)
                    ForEach(reference.accounts.filter(\.active)) { Text($0.name).tag(String?.some($0.id)) }
                }
            }
            Section {
                TextField("Nama aturan (opsional)", text: $draft.name)
                Toggle("Aktif", isOn: $draft.isActive)
                if let message {
                    Text(message).font(.footnote).foregroundStyle(Theme.negative)
                }
            }
        }
        .screenStyle()
        .navigationTitle("Aturan")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Simpan") { Task { await submit() } }.disabled(isBusy || !draft.isValid)
            }
        }
    }

    private var categories: [Category] {
        reference.categories.filter { draft.matchKind == nil || $0.kind == draft.matchKind }
    }

    private func submit() async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await save(draft)
        } catch {
            message = error.localizedDescription
        }
    }
}
