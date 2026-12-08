import SwiftUI

struct PlanningView: View {
    @Environment(Session.self) private var session
    @State private var progress: BudgetProgress?
    @State private var categories: [Category] = []
    @State private var message: String?
    @State private var editing: Category?
    @State private var amountText = ""

    var body: some View {
        NavigationStack {
            List {
                if let message {
                    ErrorRow(message: message, retry: load)
                }
                if let progress {
                    Section("Anggaran bulan ini") {
                        Text("\(Format.money(progress.totalSpent)) dari \(Format.money(progress.totalBudget))")
                            .monospacedDigit()
                    }
                    Section("Per kategori") {
                        if progress.budgets.isEmpty {
                            Text("Belum ada anggaran. Tekan + untuk menambah.").foregroundStyle(.secondary)
                        }
                        ForEach(progress.budgets) { item in
                            row(item)
                                .swipeActions {
                                    Button("Hapus", systemImage: "trash", role: .destructive) {
                                        Task { await delete(item) }
                                    }
                                }
                                .onTapGesture {
                                    amountText = item.amount.formatted(.number.grouping(.never).precision(.fractionLength(0)).locale(Format.locale))
                                    editing = categories.first { $0.id == item.categoryId }
                                }
                        }
                    }
                } else if message == nil {
                    ProgressView()
                }
            }
            .navigationTitle("Rencana")
            .screenStyle()
            .toolbar {
                Menu("Tambah", systemImage: "plus") {
                    ForEach(categories.filter { $0.kind == "expense" }) { category in
                        Button(category.name) {
                            amountText = ""
                            editing = category
                        }
                    }
                }
            }
            .alert("Anggaran \(editing?.name ?? "")", isPresented: isEditing, presenting: editing) { category in
                TextField("Jumlah (Rp)", text: $amountText)
                    .keyboardType(.numberPad)
                Button("Simpan") { Task { await save(category) } }
                Button("Batal", role: .cancel) {}
            }
            .refreshable { await load() }
            .task(id: session.dataVersion) { await load() }
        }
    }

    private var isEditing: Binding<Bool> {
        Binding(get: { editing != nil }, set: { if !$0 { editing = nil } })
    }

    private func row(_ item: BudgetProgress.Item) -> some View {
        let spent = NSDecimalNumber(decimal: item.spent).doubleValue
        let limit = NSDecimalNumber(decimal: item.amount).doubleValue
        let isOver = item.spent > item.amount
        return VStack(alignment: .leading, spacing: 6) {
            Text(item.name)
            ProgressView(value: min(spent, limit), total: limit)
                .tint(isOver ? Theme.negative : spent >= limit * 0.8 ? Theme.warning : Theme.accent)
            Label("\(Format.money(item.spent)) dari \(Format.money(item.amount))" + (isOver ? " · lewat batas" : ""),
                  systemImage: isOver ? "exclamationmark.triangle" : "checkmark.circle")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .contentShape(Rectangle())
    }

    private func load() async {
        do {
            progress = try await session.call("GET", "budgets", query: [
                "month": Format.month(.now), "tz": Format.timeZone.identifier,
            ])
            let reference: ReferenceData = try await session.call("GET", "ref")
            categories = reference.categories
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func save(_ category: Category) async {
        guard let amount = Decimal(string: amountText.filter { "0123456789".contains($0) }), amount > 0 else {
            message = "Nominal anggaran harus lebih dari 0."
            return
        }
        do {
            let _: OKResponse = try await session.call("POST", "budgets", body: BudgetRequest(
                categoryId: category.id, month: Format.month(.now), amount: amount))
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete(_ item: BudgetProgress.Item) async {
        do {
            let _: OKResponse = try await session.call("DELETE", "budgets/\(item.id)")
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
