import SwiftUI

struct PocketDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let pocket: Pocket

    @State private var detail: PocketDetail?
    @State private var schedules: [PocketSchedule] = []
    @State private var message: String?
    @State private var action: PocketAmountView.Action?
    @State private var isEditing = false
    @State private var isScheduling = false
    @State private var isConfirmingDelete = false

    private var shown: Pocket { detail?.pocket ?? pocket }

    var body: some View {
        List {
            Section { PocketRow(pocket: shown) }
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            Section {
                Button("Tambah alokasi") { action = .add }
                Button("Kurangi alokasi") { action = .reduce }.disabled(shown.balance <= 0)
                Button("Pindahkan ke Pocket lain") { action = .move }.disabled(shown.balance <= 0)
                Button("Ubah nama atau target") { isEditing = true }
            } footer: {
                Text("Alokasi bukan pengeluaran dan tidak memindahkan uang di bank.")
            }
            Section("Alokasi otomatis") {
                ForEach(schedules) { schedule in
                    VStack(alignment: .leading) {
                        LabeledContent(schedule.period == "weekly" ? "Mingguan" : "Bulanan", value: Format.money(schedule.amount))
                        Text(status(of: schedule)).font(.caption).foregroundStyle(Theme.textSecondary)
                    }
                    .swipeActions {
                        Button("Hapus", systemImage: "trash") {
                            Task { await write("DELETE", "pocket-schedules/\(schedule.id)") }
                        }
                        .tint(.red)
                        Button(schedule.isActive ? "Jeda" : "Lanjutkan") {
                            Task { await write("PATCH", "pocket-schedules/\(schedule.id)", ScheduleToggle(isActive: !schedule.isActive)) }
                        }
                    }
                }
                Button("Tambah jadwal", systemImage: "calendar.badge.plus") { isScheduling = true }
            }
            if let movements = detail?.movements, !movements.isEmpty {
                Section("Riwayat alokasi") {
                    ForEach(movements) { movement in
                        VStack(alignment: .leading) {
                            LabeledContent(movement.title,
                                           value: (movement.amount > 0 ? "+" : "−") + Format.money(abs(movement.amount)))
                            Text([Format.day(movement.createdAt), movement.txDescription].compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                }
            }
            Section {
                Button("Hapus Pocket", role: .destructive) { isConfirmingDelete = true }
                    .confirmationDialog("Hapus Pocket \(shown.name)?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                        Button("Hapus", role: .destructive) { Task { await delete() } }
                    } message: {
                        Text("Sisa \(Format.money(shown.balance)) kembali menjadi belum dialokasikan. Pocket yang punya riwayat diarsipkan.")
                    }
            }
        }
        .navigationTitle(shown.name)
        .screenStyle()
        .sheet(item: $action) { PocketAmountView(pocket: shown, action: $0) }
        .sheet(isPresented: $isEditing) { PocketFormView(accountId: shown.accountId, pocket: shown) }
        .sheet(isPresented: $isScheduling) { ScheduleFormView(pocketId: shown.id) }
        .task(id: session.dataVersion) { await load() }
    }

    private func status(of schedule: PocketSchedule) -> String {
        if !schedule.isActive { return String(localized: "Dijeda") }
        let next = String(localized: "Berikutnya \(Format.day(isoDay: schedule.nextRunDate))")
        return schedule.lastStatus == "waiting" ? String(localized: "Menunggu dana cukup") : next
    }

    private func load() async {
        do {
            let loaded: PocketDetail = try await session.call("GET", "pockets/\(pocket.id)")
            let list: ScheduleList = try await session.call("GET", "pocket-schedules", query: ["account": pocket.accountId])
            detail = loaded
            schedules = list.schedules.filter { $0.pocketId == pocket.id }
        } catch is CancellationError {
        } catch APIError.server(404, _) {
            // Pocket baru saja dihapus.
        } catch {
            message = error.localizedDescription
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
        do {
            // release=1: sisa alokasi dilepas ke saldo belum dialokasikan.
            let _: DeletedPocket = try await session.call("DELETE", "pockets/\(pocket.id)", query: ["release": "1"])
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}

struct PocketAmountView: View {
    enum Action: String, Identifiable {
        case add, reduce, move
        var id: String { rawValue }
        var title: String {
            switch self {
            case .add: String(localized: "Tambah alokasi")
            case .reduce: String(localized: "Kurangi alokasi")
            case .move: String(localized: "Pindahkan alokasi")
            }
        }
    }

    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let pocket: Pocket
    let action: Action

    @State private var amountText = ""
    @State private var targetId = ""
    @State private var others: [Pocket] = []
    @State private var message: String?
    @State private var isBusy = false

    private var amount: Decimal? {
        guard let value = MoneyText.parse(amountText), value > 0 else { return nil }
        return value
    }

    var body: some View {
        NavigationStack {
            Form {
                MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
                if action == .move {
                    Picker("Ke Pocket", selection: $targetId) {
                        Text("Pilih").tag("")
                        ForEach(others) { Text($0.name).tag($0.id) }
                    }
                }
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle(action.title)
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || amount == nil || (action == .move && targetId.isEmpty))
                }
            }
            .task {
                guard action == .move else { return }
                let list: PocketList? = try? await session.call("GET", "pockets", query: ["account": pocket.accountId])
                others = list?.pockets.filter { $0.id != pocket.id } ?? []
            }
        }
    }

    private func save() async {
        guard let amount else { return }
        isBusy = true
        defer { isBusy = false }
        do {
            if action == .move {
                _ = try await session.call("POST", "pockets/move", body: PocketMove(
                    fromPocketId: pocket.id, toPocketId: targetId, amount: amount)) as OKResponse
            } else {
                _ = try await session.call("POST", "pockets/\(pocket.id)/allocate", body: PocketAdjustment(
                    direction: action == .add ? "in" : "out", amount: amount)) as OKResponse
            }
            session.dataChanged()
            dismiss()
        } catch {
            // Server tidak menerima kunci idempotensi di sini: muat ulang agar saldo terbaru terlihat sebelum mencoba lagi.
            message = error.localizedDescription
            if (error as? APIError)?.outcomeUnknown != false {
                message = String(localized: "Belum pasti tersimpan. Tutup layar ini dan periksa saldo Pocket sebelum mencoba lagi.")
                session.dataChanged()
                isBusy = true
                amountText = ""
            }
        }
    }
}

struct ScheduleFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let pocketId: String

    @State private var amountText = ""
    @State private var period = "monthly"
    @State private var start = Date.now
    @State private var skipsWhenShort = false
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        NavigationStack {
            Form {
                MoneyField(title: String(localized: "Jumlah per jadwal (Rp)"), text: $amountText)
                Picker("Periode", selection: $period) {
                    Text("Mingguan").tag("weekly")
                    Text("Bulanan").tag("monthly")
                }
                DatePicker("Mulai", selection: $start, displayedComponents: .date)
                    .environment(\.timeZone, Format.timeZone)
                Toggle("Lewati bila dana kurang", isOn: $skipsWhenShort)
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle("Jadwal alokasi")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || (MoneyText.parse(amountText) ?? 0) <= 0)
                }
            }
        }
    }

    private func save() async {
        guard let amount = MoneyText.parse(amountText) else { return }
        isBusy = true
        defer { isBusy = false }
        do {
            let _: OKResponse = try await session.call("POST", "pocket-schedules", body: NewSchedule(
                pocketId: pocketId, amount: amount, period: period, startDate: Format.isoDay(start),
                onShort: skipsWhenShort ? "skip" : "wait"))
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}
