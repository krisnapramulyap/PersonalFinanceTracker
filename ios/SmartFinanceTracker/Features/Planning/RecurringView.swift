import SwiftUI

/// Tagihan (termasuk cicilan) dan langganan.
struct RecurringView: View {
    @Environment(Session.self) private var session
    let kind: RecurringKind

    @State private var items: [Recurring]?
    @State private var message: String?
    @State private var isAdding = false

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let items {
                if items.isEmpty {
                    Text("Belum ada \(kind.title.lowercased()). Tekan + untuk menambah.").foregroundStyle(Theme.textSecondary)
                }
                ForEach(items) { item in
                    NavigationLink {
                        RecurringDetailView(kind: kind, item: item)
                    } label: {
                        VStack(alignment: .leading) {
                            LabeledContent(item.name, value: Format.money(item.amount))
                            Text(item.isActive ? "\(RecurringKind.periodTitle(item.repeats)) · \(Format.day(isoDay: item.nextDate))"
                                               : "Nonaktif")
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle(kind.title)
        .screenStyle()
        .toolbar { Button("Tambah", systemImage: "plus") { isAdding = true } }
        .sheet(isPresented: $isAdding) { RecurringFormView(kind: kind, item: nil) }
        .task(id: session.dataVersion) { await load() }
    }

    private func load() async {
        do {
            let list: RecurringList = try await session.call("GET", kind.rawValue)
            items = list.rows
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct RecurringDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let kind: RecurringKind
    let item: Recurring

    @State private var detail: RecurringDetail?
    @State private var message: String?
    @State private var isPaying = false
    @State private var isEditing = false
    @State private var isConfirmingDelete = false

    private var shown: Recurring { detail?.bill ?? detail?.subscription ?? item }

    var body: some View {
        List {
            Section {
                LabeledContent("Jumlah", value: Format.money(shown.amount))
                LabeledContent("Pengulangan", value: RecurringKind.periodTitle(shown.repeats))
                LabeledContent(shown.isActive ? "Berikutnya" : "Terakhir dijadwalkan", value: Format.day(isoDay: shown.nextDate))
                if let total = shown.totalInstallments {
                    LabeledContent("Cicilan", value: String(localized: "\(shown.paidInstallments ?? 0) dari \(total)"))
                }
                if shown.autoRecord == true { LabeledContent("Pencatatan", value: String(localized: "Otomatis")) }
            }
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            Section {
                if shown.isActive {
                    Button("Bayar sekarang") { isPaying = true }
                }
                Button("Ubah") { isEditing = true }.disabled(detail == nil)
                Button(shown.isActive ? "Nonaktifkan" : "Aktifkan lagi") {
                    Task { await write("PATCH", ActiveChange(isActive: !shown.isActive)) }
                }
                Button("Hapus", role: .destructive) { isConfirmingDelete = true }
                    .confirmationDialog("Hapus \(shown.name)?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                        Button("Hapus", role: .destructive) {
                            Task {
                                await write("DELETE", nil)
                                if message == nil { dismiss() }
                            }
                        }
                    } message: {
                        Text("Pembayaran yang sudah tercatat tetap ada di riwayat transaksi.")
                    }
            }
            if let payments = detail?.payments, !payments.isEmpty {
                Section("Riwayat pembayaran") {
                    ForEach(payments) { payment in
                        LabeledContent("\(Format.day(payment.occurredAt)) · \(payment.accountName ?? "")",
                                       value: Format.money(payment.amount))
                    }
                }
            }
        }
        .navigationTitle(shown.name)
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .sheet(isPresented: $isPaying) { RecurringPayView(kind: kind, item: shown) }
        .sheet(isPresented: $isEditing) { RecurringFormView(kind: kind, item: shown) }
        .task(id: session.dataVersion) {
            if let loaded: RecurringDetail = try? await session.call("GET", "\(kind.rawValue)/\(item.id)") { detail = loaded }
        }
    }

    private func write(_ method: String, _ body: (any Encodable)?) async {
        do {
            let _: OKResponse = try await session.call(method, "\(kind.rawValue)/\(item.id)", body: body)
            message = nil
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct RecurringPayView: View {
    @Environment(Session.self) private var session
    let kind: RecurringKind
    let item: Recurring

    @State private var accounts: [Account] = []
    @State private var amountText = ""
    @State private var accountId = ""
    @State private var date = Date.now
    @State private var clientRef = UUID().uuidString.lowercased()

    var body: some View {
        PlanForm(title: String(localized: "Bayar \(item.name)"),
                 canSave: (MoneyText.parse(amountText) ?? 0) > 0 && !accountId.isEmpty, isRetrySafe: true) {
            let _: OKResponse = try await session.call("POST", "\(kind.rawValue)/\(item.id)/pay", body: RecurringPay(
                accountId: accountId, amount: MoneyText.parse(amountText) ?? 0, paidAt: date, clientRef: clientRef))
        } fields: {
            MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
            Picker("Dari rekening", selection: $accountId) {
                Text("Pilih").tag("")
                ForEach(accounts) { Text($0.name).tag($0.id) }
            }
            DatePicker("Tanggal", selection: $date)
        }
        .task {
            amountText = MoneyText.string(item.amount)
            let reference: ReferenceData? = try? await session.call("GET", "ref")
            accounts = reference?.accounts ?? []
            accountId = accounts.first { $0.id == item.accountId }?.id ?? ""
        }
    }
}

private struct RecurringFormView: View {
    @Environment(Session.self) private var session
    let kind: RecurringKind
    let item: Recurring?

    @State private var reference: ReferenceData?
    @State private var name = ""
    @State private var amountText = ""
    @State private var date = Date.now
    @State private var repeats = "monthly"
    @State private var accountId = ""
    @State private var categoryId = ""
    @State private var installmentsText = ""
    @State private var autoRecord = false

    private var installments: Int? {
        repeats == "once" ? nil : Int(installmentsText).flatMap { (1...600).contains($0) ? $0 : nil }
    }

    var body: some View {
        PlanForm(title: item == nil ? String(localized: "\(kind.title) baru") : String(localized: "Ubah \(kind.title.lowercased())"),
                 canSave: reference != nil && !name.trimmingCharacters(in: .whitespaces).isEmpty
                     && (MoneyText.parse(amountText) ?? 0) > 0) {
            let day = Format.isoDay(date)
            let input = RecurringInput(
                kind: kind, name: String(name.prefix(80)), amount: MoneyText.parse(amountText) ?? 0,
                date: day == item?.nextDate ? nil : day, repeats: repeats,
                accountId: accountId.isEmpty ? nil : accountId, categoryId: categoryId.isEmpty ? nil : categoryId,
                totalInstallments: installments, autoRecord: autoRecord)
            let _: OKResponse = try await session.call(item == nil ? "POST" : "PATCH",
                item.map { "\(kind.rawValue)/\($0.id)" } ?? kind.rawValue, body: input)
        } fields: {
            TextField("Nama", text: $name)
            MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
            DatePicker(kind == .bill ? "Jatuh tempo" : "Pembayaran berikutnya", selection: $date, displayedComponents: .date)
                .environment(\.timeZone, Format.timeZone)
            Picker("Pengulangan", selection: $repeats) {
                ForEach(kind.periods, id: \.self) { Text(RecurringKind.periodTitle($0)).tag($0) }
            }
            Picker("Rekening", selection: $accountId) {
                Text("Pilih saat bayar").tag("")
                ForEach(reference?.accounts ?? []) { Text($0.name).tag($0.id) }
            }
            Picker("Kategori", selection: $categoryId) {
                Text("Tanpa kategori").tag("")
                ForEach((reference?.categories.filter { $0.kind == "expense" } ?? []).arranged) { Text(reference?.categories.label($0) ?? $0.name).tag($0.id) }
            }
            if kind == .bill && repeats != "once" {
                TextField("Jumlah cicilan (opsional)", text: $installmentsText).keyboardType(.numberPad)
            }
            if kind == .subscription {
                Toggle("Catat otomatis saat jatuh tempo", isOn: $autoRecord)
            }
        }
        .task {
            if let item {
                name = item.name
                amountText = MoneyText.string(item.amount)
                date = Format.date(isoDay: item.nextDate) ?? .now
                repeats = item.repeats
                installmentsText = item.totalInstallments.map(String.init) ?? ""
                autoRecord = item.autoRecord ?? false
            }
            reference = try? await session.call("GET", "ref")
            accountId = item?.accountId ?? ""
            categoryId = item?.categoryId ?? ""
        }
    }
}
