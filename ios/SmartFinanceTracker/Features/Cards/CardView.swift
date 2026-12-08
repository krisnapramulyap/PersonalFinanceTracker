import SwiftUI

/// Kartu kredit: limit, tanggal, penyisihan, dan pembayaran. Data kartu hanya informasi; tidak mengubah saldo.
struct CardView: View {
    @Environment(Session.self) private var session
    let account: Account

    @State private var current: Account?
    @State private var card: CardInfo?
    @State private var reservations: [Reservation] = []
    @State private var payments: [Transaction] = []
    @State private var message: String?
    @State private var isLoaded = false
    @State private var isEditing = false
    @State private var isReserving = false
    @State private var isPaying = false
    @State private var pendingRelease: Reservation?

    private var funding: CardFunding {
        CardFunding(balance: (current ?? account).balance, reserved: reservations.reduce(0) { $0 + $1.amount })
    }

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if isLoaded {
                Section {
                    LabeledContent("Tagihan berjalan", value: Format.money(funding.outstanding))
                    LabeledContent("Sudah disisihkan", value: Format.money(funding.reserved))
                    LabeledContent("Belum ada dananya", value: Format.money(funding.uncovered))
                    if let limit = card?.creditLimit, limit > 0 {
                        LabeledContent("Limit", value: Format.money(limit))
                        LabeledContent("Sisa limit", value: Format.money(max(0, limit - funding.outstanding)))
                    }
                    if let day = card?.statementDay, let date = CardCycle.nextDate(day: day, from: .now) {
                        LabeledContent("Tanggal tagihan", value: Format.day(date))
                    }
                    if let day = card?.dueDay, let date = CardCycle.nextDate(day: day, from: .now) {
                        LabeledContent("Jatuh tempo", value: Format.day(date))
                    }
                    Button("Ubah data kartu") { isEditing = true }
                }
                Section {
                    Button("Bayar kartu", systemImage: "creditcard") { isPaying = true }
                        .disabled(funding.outstanding <= 0)
                } footer: {
                    Text("Pembayaran adalah transfer ke kartu, tidak dihitung sebagai pengeluaran lagi.")
                }
                Section {
                    ForEach(reservations) { reservation in
                        VStack(alignment: .leading) {
                            LabeledContent(reservation.source, value: Format.money(reservation.amount))
                            if let text = reservation.txDescription {
                                Text(text).font(.caption).foregroundStyle(Theme.textSecondary)
                            }
                        }
                        .swipeActions {
                            Button("Lepas") { pendingRelease = reservation }
                        }
                    }
                    Button("Sisihkan dana", systemImage: "plus") { isReserving = true }
                } header: {
                    Text("Penyisihan")
                } footer: {
                    Text("Penyisihan bukan pembayaran: saldo bank tidak berkurang. Geser untuk melepas.")
                }
                if !payments.isEmpty {
                    Section("Riwayat pembayaran") {
                        ForEach(payments) { TransactionRow(transaction: $0) }
                    }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle(account.name)
        .screenStyle()
        .sheet(isPresented: $isEditing) { CardFormView(accountId: account.id, card: card ?? CardInfo()) }
        .sheet(isPresented: $isReserving) { ReservationFormView(creditAccountId: account.id) }
        .sheet(isPresented: $isPaying) {
            EntryFormView(preset: EntryPreset(kind: "transfer", toAccountId: account.id, amount: funding.outstanding))
        }
        .confirmationDialog("Lepas penyisihan?",
                            isPresented: Binding(get: { pendingRelease != nil }, set: { if !$0 { pendingRelease = nil } }),
                            titleVisibility: .visible, presenting: pendingRelease) { reservation in
            Button("Lepas \(Format.money(reservation.amount))") { Task { await release(reservation) } }
        }
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
    }

    private func load() async {
        do {
            let detail: AccountDetail = try await session.call("GET", "accounts/\(account.id)")
            let info: CardResponse = try await session.call("GET", "accounts/\(account.id)/card")
            let held: ReservationList = try await session.call("GET", "reservations", query: ["credit": account.id])
            let history: TransactionPage = try await session.call("GET", "transactions",
                query: ["account": account.id, "kind": "transfer", "limit": "10"])
            current = detail.account
            card = info.card
            reservations = held.reservations
            payments = history.rows
            isLoaded = true
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func release(_ reservation: Reservation) async {
        do {
            let _: OKResponse = try await session.call("DELETE", "reservations/\(reservation.id)")
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}

struct CardFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let accountId: String
    let card: CardInfo

    @State private var limitText = ""
    @State private var statementDay = 0
    @State private var dueDay = 0
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        NavigationStack {
            Form {
                MoneyField(title: String(localized: "Limit (Rp)"), text: $limitText)
                dayPicker(String(localized: "Tanggal tagihan"), $statementDay)
                dayPicker(String(localized: "Jatuh tempo"), $dueDay)
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle("Data kartu")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }.disabled(isBusy)
                }
            }
            .onAppear {
                limitText = card.creditLimit.map { MoneyText.string($0) } ?? ""
                statementDay = card.statementDay ?? 0
                dueDay = card.dueDay ?? 0
            }
        }
    }

    private func dayPicker(_ title: String, _ selection: Binding<Int>) -> some View {
        Picker(title, selection: selection) {
            Text("Belum diisi").tag(0)
            ForEach(1...31, id: \.self) { Text("\($0)").tag($0) }
        }
    }

    private func save() async {
        isBusy = true
        defer { isBusy = false }
        // PUT mengganti seluruh data: iuran, bunga, status, dan catatan yang lama ikut dikirim.
        var updated = card
        updated.creditLimit = MoneyText.parse(limitText)
        updated.statementDay = statementDay == 0 ? nil : statementDay
        updated.dueDay = dueDay == 0 ? nil : dueDay
        do {
            let _: OKResponse = try await session.call("PUT", "accounts/\(accountId)/card", body: updated)
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}

struct ReservationFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let creditAccountId: String

    @State private var reference: ReferenceData?
    @State private var amountText = ""
    @State private var sourceId = ""
    @State private var pocketId = ""
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        NavigationStack {
            Form {
                MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
                FundingSourcePicker(reference: reference, sourceId: $sourceId, pocketId: $pocketId)
                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
            }
            .navigationTitle("Sisihkan dana")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || (MoneyText.parse(amountText) ?? 0) <= 0 || sourceId.isEmpty)
                }
            }
            .task {
                do { reference = try await session.call("GET", "ref") } catch { message = error.localizedDescription }
            }
        }
    }

    private func save() async {
        guard let amount = MoneyText.parse(amountText) else { return }
        isBusy = true
        defer { isBusy = false }
        do {
            let _: OKResponse = try await session.call("POST", "reservations", body: NewReservation(
                creditAccountId: creditAccountId, sourceAccountId: sourceId,
                sourcePocketId: pocketId.isEmpty ? nil : pocketId, amount: amount))
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
            // Tanpa kunci idempotensi: jangan kirim ulang bila hasilnya tidak diketahui.
            if (error as? APIError)?.outcomeUnknown != false {
                message = String(localized: "Belum pasti tersimpan. Tutup layar ini dan periksa daftar penyisihan.")
                amountText = ""
                session.dataChanged()
            }
        }
    }
}

/// Sumber dana penyisihan: rekening mana pun selain kartu kredit, dari Pocket atau saldo belum dialokasikan.
struct FundingSourcePicker: View {
    let reference: ReferenceData?
    @Binding var sourceId: String
    @Binding var pocketId: String

    private var accounts: [Account] { reference?.accounts.filter { $0.type != "credit" } ?? [] }
    private var pockets: [Pocket] { reference?.pockets?.filter { $0.accountId == sourceId } ?? [] }

    var body: some View {
        Picker("Dari rekening", selection: $sourceId) {
            Text("Pilih").tag("")
            ForEach(accounts) { Text($0.name).tag($0.id) }
        }
        .onChange(of: sourceId) { pocketId = "" }
        if !sourceId.isEmpty {
            Picker("Dari Pocket", selection: $pocketId) {
                Text(unallocatedTitle).tag("")
                ForEach(pockets) { Text("\($0.name) (\(Format.money($0.balance)))").tag($0.id) }
            }
        }
    }

    private var unallocatedTitle: String {
        let free = accounts.first { $0.id == sourceId }?.unallocated
        return free.map { String(localized: "Belum dialokasikan (\(Format.money($0)))") } ?? String(localized: "Belum dialokasikan")
    }
}
