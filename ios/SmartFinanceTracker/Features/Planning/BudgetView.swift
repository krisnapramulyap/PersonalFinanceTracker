import SwiftUI

struct BudgetView: View {
    @Environment(Session.self) private var session
    @State private var month = Date.now
    @State private var progress: BudgetProgress?
    @State private var categories: [Category] = []
    @State private var message: String?
    @State private var editing: Category?
    @State private var amountText = ""

    private struct Key: Equatable {
        let month: String
        let version: Int
    }

    private var title: String {
        var style = Date.FormatStyle().month(.wide).year().locale(Format.locale)
        style.timeZone = Format.timeZone
        return month.formatted(style)
    }

    var body: some View {
        List {
            Section {
                HStack {
                    Button("Bulan sebelumnya", systemImage: "chevron.left") { shift(-1) }
                    Spacer()
                    Text(title).bold()
                    Spacer()
                    Button("Bulan berikutnya", systemImage: "chevron.right") { shift(1) }
                }
                .labelStyle(.iconOnly)
                .buttonStyle(.borderless)
            }
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let progress {
                Section {
                    Text("\(Format.money(progress.totalSpent)) dari \(Format.money(progress.totalBudget))")
                        .monospacedDigit()
                }
                Section("Per kategori") {
                    if progress.budgets.isEmpty {
                        Text("Belum ada anggaran. Tekan + untuk menambah.").foregroundStyle(Theme.textSecondary)
                        Button("Salin dari bulan sebelumnya") { Task { await copyPrevious() } }
                    }
                    ForEach(progress.budgets) { item in
                        row(item)
                            .swipeActions {
                                Button("Hapus", systemImage: "trash") { Task { await delete(item) } }.tint(.red)
                            }
                            .onTapGesture {
                                amountText = MoneyText.string(item.amount)
                                editing = categories.first { $0.id == item.categoryId }
                            }
                    }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Anggaran")
        .screenStyle()
        .toolbar {
            Menu("Tambah", systemImage: "plus") {
                ForEach(categories.filter { $0.kind == "expense" }.arranged) { category in
                    Button(categories.label(category)) {
                        amountText = ""
                        editing = category
                    }
                }
            }
        }
        .alert("Anggaran \(editing?.name ?? "")",
               isPresented: Binding(get: { editing != nil }, set: { if !$0 { editing = nil } }),
               presenting: editing) { category in
            TextField("Jumlah (Rp)", text: $amountText)
                .keyboardType(.decimalPad)
            Button("Simpan") { Task { await save(category) } }
            Button("Batal", role: .cancel) {}
        }
        .refreshable { await load() }
        .task(id: Key(month: Format.month(month), version: session.dataVersion)) { await load() }
    }

    private func shift(_ value: Int) {
        month = Format.calendar.date(byAdding: .month, value: value, to: month) ?? month
        progress = nil
    }

    private func row(_ item: BudgetProgress.Item) -> some View {
        let spent = NSDecimalNumber(decimal: item.spent).doubleValue
        let limit = NSDecimalNumber(decimal: item.amount).doubleValue
        let isOver = item.spent > item.amount
        return VStack(alignment: .leading, spacing: 6) {
            Text(item.name)
            ProgressView(value: min(max(spent, 0), limit), total: limit)
                .tint(isOver ? Theme.negative : spent >= limit * 0.8 ? Theme.warning : Theme.accent)
            // Not a Label: inside a List its icon gets the wide row inset.
            HStack(spacing: 4) {
                Image(systemName: isOver ? "exclamationmark.triangle" : "checkmark.circle")
                    .accessibilityHidden(true)
                Text("\(Format.money(item.spent)) dari \(Format.money(item.amount))" + (isOver ? " · lewat batas" : ""))
            }
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        .contentShape(Rectangle())
    }

    private func load() async {
        do {
            let loaded: BudgetProgress = try await session.call("GET", "budgets", query: [
                "month": Format.month(month), "tz": Format.timeZone.identifier,
            ])
            let reference: ReferenceData = try await session.call("GET", "ref")
            try Task.checkCancellation()
            progress = loaded
            categories = reference.categories
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func save(_ category: Category) async {
        guard let amount = MoneyText.parse(MoneyText.clean(amountText)), amount > 0 else {
            message = "Nominal anggaran harus lebih dari 0."
            return
        }
        await write("POST", "budgets", BudgetRequest(categoryId: category.id, month: Format.month(month), amount: amount))
    }

    private func copyPrevious() async {
        let previous = Format.calendar.date(byAdding: .month, value: -1, to: month) ?? month
        await write("POST", "budgets/copy", BudgetCopy(from: Format.month(previous), to: Format.month(month)))
    }

    private func delete(_ item: BudgetProgress.Item) async {
        await write("DELETE", "budgets/\(item.id)", nil)
    }

    private func write(_ method: String, _ path: String, _ body: (any Encodable)?) async {
        do {
            let _: OKResponse = try await session.call(method, path, body: body)
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
