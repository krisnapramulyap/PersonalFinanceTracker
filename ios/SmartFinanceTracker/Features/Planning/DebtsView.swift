import SwiftUI

struct DebtsView: View {
    @Environment(Session.self) private var session
    @State private var direction = "payable"
    @State private var debts: [Debt]?
    @State private var message: String?
    @State private var isAdding = false

    var body: some View {
        List {
            Picker("Jenis", selection: $direction) {
                Text("Utang saya").tag("payable")
                Text("Piutang").tag("receivable")
            }
            .pickerStyle(.segmented)
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let debts {
                let shown = debts.filter { $0.direction == direction }
                if shown.isEmpty {
                    Text("Belum ada catatan.").foregroundStyle(Theme.textSecondary)
                } else {
                    LabeledContent("Sisa", value: Format.money(shown.reduce(0) { $0 + $1.remainingAmount })).bold()
                }
                ForEach(shown) { debt in
                    NavigationLink {
                        DebtDetailView(debt: debt)
                    } label: {
                        VStack(alignment: .leading) {
                            LabeledContent(debt.personName, value: Format.money(debt.remainingAmount))
                            Text(debt.status == "paid" ? "Lunas"
                                 : debt.dueDate.map { "Jatuh tempo \(Format.day(isoDay: $0))" } ?? "Belum lunas")
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Utang & piutang")
        .screenStyle()
        .toolbar { Button("Tambah", systemImage: "plus") { isAdding = true } }
        .sheet(isPresented: $isAdding) { DebtFormView(direction: direction) }
        .task(id: session.dataVersion) { await load() }
    }

    private func load() async {
        do {
            let list: DebtList = try await session.call("GET", "debts")
            debts = list.rows
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct DebtDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let debt: Debt

    @State private var detail: DebtDetail?
    @State private var message: String?
    @State private var isPaying = false
    @State private var isConfirmingDelete = false
    @State private var pendingPayment: DebtPayment?

    private var shown: Debt { detail?.debt ?? debt }

    var body: some View {
        List {
            Section {
                LabeledContent("Nilai awal", value: Format.money(shown.amount))
                LabeledContent("Sudah dibayar", value: Format.money(shown.paidAmount))
                LabeledContent("Sisa", value: Format.money(shown.remainingAmount))
                if let due = shown.dueDate { LabeledContent("Jatuh tempo", value: Format.day(isoDay: due)) }
                if let text = shown.description, !text.isEmpty { LabeledContent("Keterangan", value: text) }
            }
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            if shown.remainingAmount > 0 {
                Button(shown.isPayable ? "Bayar" : "Terima pembayaran") { isPaying = true }
            }
            if let payments = detail?.payments, !payments.isEmpty {
                Section("Pembayaran") {
                    ForEach(payments) { payment in
                        LabeledContent("\(Format.day(payment.paidAt)) · \(payment.accountName ?? String(localized: "tanpa kas"))",
                                       value: Format.money(payment.amount))
                            .swipeActions {
                                Button("Hapus") { pendingPayment = payment }.tint(.red)
                            }
                    }
                }
            }
            Section {
                Button("Hapus catatan", role: .destructive) { isConfirmingDelete = true }
                    .confirmationDialog("Hapus catatan ini?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                        Button("Hapus", role: .destructive) { Task { await delete() } }
                    } message: {
                        Text("Pergerakan kas yang terkait ikut terhapus.")
                    }
            }
        }
        .navigationTitle(shown.personName)
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .sheet(isPresented: $isPaying) { DebtPaymentView(debt: shown) }
        .confirmationDialog("Hapus pembayaran ini?",
                            isPresented: Binding(get: { pendingPayment != nil }, set: { if !$0 { pendingPayment = nil } }),
                            titleVisibility: .visible, presenting: pendingPayment) { payment in
            Button("Hapus \(Format.money(payment.amount))", role: .destructive) {
                Task { await write("debt-payments/\(payment.id)") }
            }
        }
        .task(id: session.dataVersion) {
            if let loaded: DebtDetail = try? await session.call("GET", "debts/\(debt.id)") { detail = loaded }
        }
    }

    private func write(_ path: String) async {
        do {
            let _: OKResponse = try await session.call("DELETE", path)
            message = nil
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete() async {
        await write("debts/\(debt.id)")
        if message == nil { dismiss() }
    }
}

private struct CashAccountPicker: View {
    @Environment(Session.self) private var session
    let title: String
    @Binding var accountId: String
    @State private var accounts: [Account] = []

    var body: some View {
        Picker(title, selection: $accountId) {
            Text("Tidak dicatat di kas").tag("")
            ForEach(accounts.filter { $0.type != "credit" }) { Text($0.name).tag($0.id) }
        }
        .task {
            let reference: ReferenceData? = try? await session.call("GET", "ref")
            accounts = reference?.accounts ?? []
        }
    }
}

private struct DebtFormView: View {
    @Environment(Session.self) private var session

    @State var direction: String
    @State private var name = ""
    @State private var amountText = ""
    @State private var accountId = ""
    @State private var occurred = Date.now
    @State private var hasDue = false
    @State private var due = Date.now
    @State private var note = ""
    @State private var clientRef = UUID().uuidString.lowercased()

    var body: some View {
        PlanForm(title: String(localized: "Catatan baru"),
                 canSave: !name.trimmingCharacters(in: .whitespaces).isEmpty && (MoneyText.parse(amountText) ?? 0) > 0,
                 isRetrySafe: true) {
            let _: OKResponse = try await session.call("POST", "debts", body: NewDebt(
                direction: direction, personName: String(name.prefix(80)), amount: MoneyText.parse(amountText) ?? 0,
                accountId: accountId.isEmpty ? nil : accountId, occurredAt: occurred,
                dueDate: hasDue ? Format.isoDay(due) : nil,
                description: note.isEmpty ? nil : String(note.prefix(200)), clientRef: clientRef))
        } fields: {
            Picker("Jenis", selection: $direction) {
                Text("Saya berutang").tag("payable")
                Text("Orang berutang").tag("receivable")
            }
            TextField("Nama orang", text: $name)
            MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
            CashAccountPicker(title: direction == "payable" ? String(localized: "Uang masuk ke") : String(localized: "Uang keluar dari"), accountId: $accountId)
            DatePicker("Tanggal", selection: $occurred)
            OptionalDatePicker(title: String(localized: "Ada jatuh tempo"), isOn: $hasDue, date: $due)
            TextField("Keterangan (opsional)", text: $note)
        }
    }
}

private struct DebtPaymentView: View {
    @Environment(Session.self) private var session
    let debt: Debt

    @State private var amountText = ""
    @State private var accountId = ""
    @State private var date = Date.now
    @State private var clientRef = UUID().uuidString.lowercased()

    private var amount: Decimal? {
        guard let value = MoneyText.parse(amountText), value > 0, value <= debt.remainingAmount else { return nil }
        return value
    }

    var body: some View {
        PlanForm(title: debt.isPayable ? String(localized: "Bayar utang") : String(localized: "Terima pembayaran"), canSave: amount != nil, isRetrySafe: true) {
            let _: OKResponse = try await session.call("POST", "debts/\(debt.id)/payments", body: NewDebtPayment(
                amount: amount ?? 0, accountId: accountId.isEmpty ? nil : accountId, paidAt: date, clientRef: clientRef))
        } fields: {
            MoneyField(title: String(localized: "Jumlah (maks \(Format.money(debt.remainingAmount)))"), text: $amountText)
            CashAccountPicker(title: debt.isPayable ? String(localized: "Dibayar dari") : String(localized: "Masuk ke"), accountId: $accountId)
            DatePicker("Tanggal", selection: $date)
        }
        .onAppear { amountText = MoneyText.string(debt.remainingAmount) }
    }
}
