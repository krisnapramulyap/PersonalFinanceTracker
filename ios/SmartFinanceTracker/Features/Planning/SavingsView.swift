import SwiftUI

struct SavingsView: View {
    @Environment(Session.self) private var session
    @State private var goals: [SavingsGoal]?
    @State private var showsArchived = false
    @State private var message: String?
    @State private var isAdding = false

    private struct Key: Equatable {
        let archived: Bool
        let version: Int
    }

    var body: some View {
        List {
            Toggle("Tampilkan arsip", isOn: $showsArchived)
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let goals {
                if goals.isEmpty {
                    Text(showsArchived ? "Tidak ada arsip." : "Belum ada target. Tekan + untuk menambah.")
                        .foregroundStyle(Theme.textSecondary)
                }
                ForEach(goals) { goal in
                    NavigationLink {
                        SavingsDetailView(goal: goal)
                    } label: {
                        GoalRow(goal: goal)
                    }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Target tabungan")
        .screenStyle()
        .toolbar { Button("Tambah", systemImage: "plus") { isAdding = true } }
        .sheet(isPresented: $isAdding) { GoalFormView() }
        .task(id: Key(archived: showsArchived, version: session.dataVersion)) { await load() }
    }

    private func load() async {
        do {
            let list: SavingsList = try await session.call("GET", "savings", query: showsArchived ? ["archived": "1"] : [:])
            goals = list.rows
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct GoalRow: View {
    let goal: SavingsGoal

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(goal.name)
            ProgressView(value: min(1, max(0, NSDecimalNumber(decimal: goal.savedAmount / goal.targetAmount).doubleValue)))
            Text(String(localized: "\(Format.money(goal.savedAmount)) dari \(Format.money(goal.targetAmount))")
                 + (goal.targetDate.map { " · \(Format.day(isoDay: $0))" } ?? ""))
                .font(.caption).foregroundStyle(Theme.textSecondary)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct SavingsDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let goal: SavingsGoal

    @State private var detail: SavingsDetail?
    @State private var message: String?
    @State private var moveKind: String?
    @State private var isConfirmingDelete = false

    private var shown: SavingsGoal { detail?.goal ?? goal }

    var body: some View {
        List {
            Section {
                GoalRow(goal: shown)
                if let account = shown.accountName { LabeledContent("Rekening", value: account) }
            } footer: {
                Text("Setoran hanya penanda dana; saldo rekening tidak berubah.")
            }
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            if !shown.isArchived {
                Section {
                    Button("Setor") { moveKind = "deposit" }
                    Button("Tarik") { moveKind = "withdraw" }.disabled(shown.savedAmount <= 0)
                }
            }
            if let moves = detail?.moves, !moves.isEmpty {
                Section("Riwayat") {
                    ForEach(moves) { move in
                        LabeledContent(Format.day(move.occurredAt),
                                       value: (move.kind == "deposit" ? "+" : "−") + Format.money(move.amount))
                            .swipeActions {
                                Button("Batalkan") { Task { await write("DELETE", "savings-movements/\(move.id)") } }.tint(.red)
                            }
                    }
                }
            }
            Section {
                Button(shown.isArchived ? "Keluarkan dari arsip" : "Arsipkan") {
                    Task { await write("PATCH", "savings/\(goal.id)", ArchiveChange(isArchived: !shown.isArchived)) }
                }
                Button("Hapus target", role: .destructive) { isConfirmingDelete = true }
                    .confirmationDialog("Hapus target \(shown.name) beserta riwayatnya?",
                                        isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                        Button("Hapus", role: .destructive) { Task { await delete() } }
                    }
            }
        }
        .navigationTitle(shown.name)
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .sheet(isPresented: Binding(get: { moveKind != nil }, set: { if !$0 { moveKind = nil } })) {
            SavingsMoveView(goalId: goal.id, kind: moveKind ?? "deposit")
        }
        .task(id: session.dataVersion) {
            if let loaded: SavingsDetail = try? await session.call("GET", "savings/\(goal.id)") { detail = loaded }
        }
    }

    private func write(_ method: String, _ path: String, _ body: (any Encodable)? = nil) async {
        do {
            let _: OKResponse = try await session.call(method, path, body: body)
            message = nil
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete() async {
        await write("DELETE", "savings/\(goal.id)")
        if message == nil { dismiss() }
    }
}

private struct SavingsMoveView: View {
    @Environment(Session.self) private var session
    let goalId: String
    let kind: String

    @State private var amountText = ""
    @State private var clientRef = UUID().uuidString.lowercased()

    var body: some View {
        PlanForm(title: kind == "deposit" ? String(localized: "Setor") : String(localized: "Tarik"),
                 canSave: (MoneyText.parse(amountText) ?? 0) > 0, isRetrySafe: true) {
            let _: OKResponse = try await session.call("POST", "savings/\(goalId)/moves", body: NewSavingsMove(
                kind: kind, amount: MoneyText.parse(amountText) ?? 0, clientRef: clientRef))
        } fields: {
            MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
        }
    }
}

private struct GoalFormView: View {
    @Environment(Session.self) private var session

    @State private var accounts: [Account] = []
    @State private var name = ""
    @State private var targetText = ""
    @State private var accountId = ""
    @State private var hasDate = false
    @State private var date = Date.now

    var body: some View {
        PlanForm(title: String(localized: "Target baru"),
                 canSave: !name.trimmingCharacters(in: .whitespaces).isEmpty && (MoneyText.parse(targetText) ?? 0) > 0) {
            let _: OKResponse = try await session.call("POST", "savings", body: NewGoal(
                name: String(name.prefix(80)), targetAmount: MoneyText.parse(targetText) ?? 0,
                targetDate: hasDate ? Format.isoDay(date) : nil, accountId: accountId.isEmpty ? nil : accountId))
        } fields: {
            TextField("Nama target", text: $name)
            MoneyField(title: String(localized: "Target (Rp)"), text: $targetText)
            Picker("Rekening", selection: $accountId) {
                Text("Tidak ditentukan").tag("")
                ForEach(accounts.filter { $0.type != "credit" }) { Text($0.name).tag($0.id) }
            }
            OptionalDatePicker(title: String(localized: "Pakai tanggal target"), isOn: $hasDate, date: $date)
        }
        .task {
            let reference: ReferenceData? = try? await session.call("GET", "ref")
            accounts = reference?.accounts ?? []
        }
    }
}
