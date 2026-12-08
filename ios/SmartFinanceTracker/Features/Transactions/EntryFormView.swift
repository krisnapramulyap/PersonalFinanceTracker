import PhotosUI
import SwiftUI

/// Isian awal, mis. saat membayar kartu kredit atau mencatat ulang transaksi.
struct EntryPreset {
    var kind = "expense"
    var toAccountId = ""
    var amount: Decimal? = nil
    var accountId = ""
    var categoryId = ""
    var note = ""
    var merchant: String? = nil
    var paymentMethod: String? = nil
}

extension EntryPreset {
    /// Salinan pemasukan/pengeluaran biasa. Tanggalnya hari ini dan mendapat client_ref baru;
    /// tidak tersimpan sebelum pengguna menekan Simpan.
    init?(duplicating transaction: Transaction) {
        guard transaction.isEditable else { return nil }
        self.init(kind: transaction.kind.rawValue, amount: transaction.amount,
                  accountId: transaction.accountId ?? "", categoryId: transaction.categoryId ?? "",
                  note: transaction.description ?? "", merchant: transaction.merchant,
                  paymentMethod: transaction.paymentMethod)
    }
}

struct EntryFormView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss

    @State private var reference: ReferenceData?
    @State private var kind = "expense"
    @State private var amountText = ""
    @State private var feeText = ""
    @State private var accountId = ""
    @State private var toAccountId = ""
    @State private var categoryId = ""
    @State private var date = Date.now
    @State private var note = ""
    @State private var photo: PhotosPickerItem?
    @State private var jpeg: Data?
    @State private var message: String?
    @State private var isBusy = false
    /// Satu operasi = satu client_ref, dipakai lagi saat kirim ulang.
    @State private var clientRef = UUID().uuidString.lowercased()
    /// Terisi bila hasil pengiriman tidak diketahui; hanya isian yang sama yang boleh dikirim ulang.
    @State private var unconfirmed: EntryRequest?
    /// Transaksi sudah tersimpan tetapi lampirannya belum.
    @State private var isSaved = false
    @State private var allocation = AllocationDraft()
    @State private var reservesNow = false
    @State private var reserveText = ""
    @State private var reserveSourceId = ""
    @State private var reservePocketId = ""
    @State private var destPocketId = ""
    @State private var held: [Reservation] = []
    @State private var usedReservationIds: Set<String> = []

    private let preset: EntryPreset

    init(preset: EntryPreset = EntryPreset()) {
        self.preset = preset
        _accountId = State(initialValue: preset.accountId)
        _categoryId = State(initialValue: preset.categoryId)
        _note = State(initialValue: preset.note)
        _kind = State(initialValue: preset.kind)
        _toAccountId = State(initialValue: preset.toAccountId)
        _amountText = State(initialValue: preset.amount.map { MoneyText.string($0) } ?? "")
    }

    private var account: Account? { reference?.accounts.first { $0.id == accountId } }
    private var destination: Account? { reference?.accounts.first { $0.id == toAccountId } }

    private func pockets(of id: String) -> [Pocket] {
        reference?.pockets?.filter { $0.accountId == id } ?? []
    }

    private var showsAllocation: Bool {
        kind == "expense" && account != nil && account?.type != "credit" && !pockets(of: accountId).isEmpty
    }

    private var showsReservation: Bool { kind == "expense" && account?.type == "credit" }

    private var usedTotal: Decimal {
        held.filter { usedReservationIds.contains($0.id) }.reduce(0) { $0 + $1.amount }
    }

    private var problem: String? {
        guard let amount else { return nil }
        if showsAllocation {
            return allocation.problem(amount: amount, unallocated: account?.unallocated ?? 0, pockets: pockets(of: accountId))
        }
        if showsReservation && reservesNow {
            guard let value = MoneyText.parse(reserveText), value > 0 else { return String(localized: "Isi jumlah yang disisihkan.") }
            if value > amount { return String(localized: "Penyisihan melebihi nominal pembelian.") }
            if reserveSourceId.isEmpty { return String(localized: "Pilih rekening sumber dana.") }
        }
        if kind == "transfer" && usedTotal > amount { return String(localized: "Penyisihan yang dipakai melebihi nominal pembayaran.") }
        return nil
    }

    private var categories: [Category] {
        reference?.categories.filter { $0.kind == kind } ?? []
    }

    private var amount: Decimal? {
        guard let value = MoneyText.parse(amountText), value > 0 else { return nil }
        return value
    }

    private var isValid: Bool {
        guard amount != nil, !accountId.isEmpty, problem == nil else { return false }
        return kind == "transfer" ? !toAccountId.isEmpty && toAccountId != accountId : !categoryId.isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Picker("Jenis", selection: $kind) {
                        Text("Pengeluaran").tag("expense")
                        Text("Pemasukan").tag("income")
                        Text("Transfer").tag("transfer")
                    }
                    .pickerStyle(.segmented)
                    MoneyField(title: String(localized: "Jumlah (Rp)"), text: $amountText)
                    accountPicker(kind == "transfer" ? String(localized: "Dari rekening") : String(localized: "Rekening"), selection: $accountId)
                    if kind == "transfer" {
                        accountPicker(String(localized: "Ke rekening"), selection: $toAccountId)
                        MoneyField(title: String(localized: "Biaya admin (opsional)"), text: $feeText)
                    } else {
                        Picker("Kategori", selection: $categoryId) {
                            Text("Pilih").tag("")
                            ForEach(categories.arranged) { Text(categories.label($0)).tag($0.id) }
                        }
                    }
                    DatePicker("Tanggal", selection: $date)
                    TextField("Keterangan (opsional)", text: $note)
                }
                .disabled(unconfirmed != nil || isSaved)

                Group {
                    if showsAllocation { allocationSection }
                    if showsReservation { reservationSection }
                    if kind == "transfer" { transferExtras }
                }
                .disabled(unconfirmed != nil || isSaved)

                if let problem {
                    Text(problem).foregroundStyle(Theme.warning)
                }

                PhotosPicker(selection: $photo, matching: .images) {
                    Label(jpeg == nil ? "Lampirkan foto" : "Foto terpilih (ganti)", systemImage: "paperclip")
                }

                if let message {
                    Text(message).foregroundStyle(Theme.negative)
                }
                if unconfirmed != nil && !isSaved {
                    Text("Belum pasti tersimpan. Tekan Simpan untuk mengirim ulang (tidak akan ganda), atau Batal lalu periksa riwayat.")
                        .font(.footnote)
                }
            }
            .navigationTitle(kind == "transfer" && destination?.type == "credit" ? "Bayar kartu" : "Transaksi Baru")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(isSaved ? "Tutup" : "Batal") {
                        if unconfirmed != nil { session.dataChanged() }
                        dismiss()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Simpan") { Task { await save() } }
                        .disabled(isBusy || !isValid)
                }
            }
            .onChange(of: kind) { categoryId = "" }
            .onChange(of: accountId) { allocation = AllocationDraft(method: account?.defaultAllocMethod ?? "manual") }
            .onChange(of: toAccountId) { destPocketId = "" }
            .task(id: "\(accountId)|\(toAccountId)|\(destination?.type ?? "")") { await loadReservations() }
            .onChange(of: photo) { Task { await loadPhoto() } }
            .task { await loadReference() }
        }
    }

    private var allocationSection: some View {
        Section("Alokasi Pocket") {
            Picker("Metode", selection: $allocation.method) {
                ForEach(AllocMethod.all, id: \.self) { Text(AllocMethod.title($0)).tag($0) }
            }
            .pickerStyle(.inline)
            .labelsHidden()
            if allocation.method == "direct" {
                Picker("Pocket", selection: $allocation.pocketId) {
                    Text("Pilih").tag("")
                    ForEach(pockets(of: accountId)) { Text("\($0.name) (\(Format.money($0.balance)))").tag($0.id) }
                }
            }
            if allocation.method == "unallocated", let amount, amount > max(account?.unallocated ?? 0, 0) {
                Toggle("Tetap catat, tandai kelebihan alokasi", isOn: $allocation.overdraw)
            }
        }
    }

    private var reservationSection: some View {
        Section {
            Toggle("Sisihkan dana sekarang", isOn: $reservesNow)
                .onChange(of: reservesNow) {
                    if reservesNow && reserveText.isEmpty { reserveText = amountText }
                }
            if reservesNow {
                MoneyField(title: String(localized: "Jumlah disisihkan (boleh sebagian)"), text: $reserveText)
                FundingSourcePicker(reference: reference, sourceId: $reserveSourceId, pocketId: $reservePocketId)
            }
        } footer: {
            Text("Opsional. Bisa juga disisihkan nanti dari layar kartu. Saldo bank tidak berkurang.")
        }
    }

    @ViewBuilder
    private var transferExtras: some View {
        if destination?.type == "credit" {
            if !held.isEmpty {
                Section("Pakai penyisihan") {
                    ForEach(held) { reservation in
                        Toggle(isOn: Binding(
                            get: { usedReservationIds.contains(reservation.id) },
                            set: { isOn in
                                if isOn { usedReservationIds.insert(reservation.id) } else { usedReservationIds.remove(reservation.id) }
                            }
                        )) {
                            LabeledContent(reservation.source, value: Format.money(reservation.amount))
                        }
                    }
                }
            }
        } else if !pockets(of: toAccountId).isEmpty {
            Picker("Masukkan ke Pocket", selection: $destPocketId) {
                Text("Tidak").tag("")
                ForEach(pockets(of: toAccountId)) { Text($0.name).tag($0.id) }
            }
        }
    }

    private func loadReservations() async {
        held = []
        usedReservationIds = []
        guard kind == "transfer", destination?.type == "credit", !accountId.isEmpty else { return }
        let list: ReservationList? = try? await session.call("GET", "reservations",
            query: ["credit": toAccountId, "source": accountId])
        held = list?.reservations ?? []
    }

    private func accountPicker(_ title: String, selection: Binding<String>) -> some View {
        Picker(title, selection: selection) {
            Text("Pilih").tag("")
            ForEach(reference?.accounts ?? []) { Text($0.name).tag($0.id) }
        }
    }

    private func loadReference() async {
        do {
            let data: ReferenceData = try await session.call("GET", "ref")
            reference = data
            // Isian salinan bisa merujuk rekening atau kategori yang sudah tidak ada.
            if !accountId.isEmpty && !data.accounts.contains(where: { $0.id == accountId }) { accountId = "" }
            if !categoryId.isEmpty && !data.categories.contains(where: { $0.id == categoryId }) { categoryId = "" }
            if !accountId.isEmpty { allocation = AllocationDraft(method: account?.defaultAllocMethod ?? "manual") }
            if accountId.isEmpty {
                accountId = data.accounts.first { $0.id != toAccountId && (toAccountId.isEmpty || $0.type != "credit") }?.id ?? ""
            }
        } catch {
            message = error.localizedDescription
        }
    }

    private func loadPhoto() async {
        guard let photo, let data = try? await photo.loadTransferable(type: Data.self) else { return }
        jpeg = ImageCompression.jpeg(from: data)
        message = jpeg == nil ? String(localized: "Foto tidak bisa dipakai.") : nil
    }

    private func save() async {
        guard let amount else { return }
        let isTransfer = kind == "transfer"
        var draft = EntryRequest(
            clientRef: clientRef,
            kind: kind,
            amount: amount,
            accountId: accountId,
            toAccountId: isTransfer ? toAccountId : nil,
            categoryId: isTransfer ? nil : categoryId,
            occurredAt: date,
            description: note.isEmpty ? nil : String(note.prefix(200)),
            fee: isTransfer ? MoneyText.parse(feeText) : nil
        )
        if !isTransfer && kind == preset.kind {
            draft.merchant = preset.merchant
            draft.paymentMethod = preset.paymentMethod
        }
        if showsAllocation {
            draft.allocMethod = allocation.method
            draft.allocPocketId = allocation.method == "direct" ? allocation.pocketId : nil
            draft.allocOverdraw = allocation.method == "unallocated" ? allocation.overdraw : nil
        }
        if showsReservation && reservesNow, let value = MoneyText.parse(reserveText) {
            draft.reserve = [ReserveLine(sourceAccountId: reserveSourceId,
                                         sourcePocketId: reservePocketId.isEmpty ? nil : reservePocketId, amount: value)]
        }
        if isTransfer {
            draft.destPocketId = destination?.type != "credit" && !destPocketId.isEmpty ? destPocketId : nil
            draft.useReservationIds = usedReservationIds.isEmpty ? nil : usedReservationIds.sorted()
        }
        let entry = unconfirmed ?? draft
        isBusy = true
        defer { isBusy = false }
        if !isSaved {
            do {
                // Dengan foto, antrean tidak dipakai agar lampirannya tidak hilang.
                if jpeg == nil {
                    if try await session.submit(entry) {
                        dismiss()
                        return
                    }
                } else {
                    let _: OKResponse = try await session.call("POST", "entries", body: entry)
                }
                isSaved = true
                unconfirmed = nil
                session.dataChanged()
            } catch {
                message = error.localizedDescription
                unconfirmed = (error as? APIError)?.outcomeUnknown == false ? nil : entry
                return
            }
        }
        if let jpeg {
            do {
                try await session.attach(jpeg, toClientRef: entry.clientRef, isTransfer: entry.kind == "transfer")
                session.dataChanged()
            } catch {
                message = String(localized: "Transaksi tersimpan, tetapi foto gagal diunggah: \(error.localizedDescription) Tekan Simpan untuk mencoba lagi.")
                return
            }
        }
        dismiss()
    }
}
