import PhotosUI
import SwiftUI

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

    private var categories: [Category] {
        reference?.categories.filter { $0.kind == kind } ?? []
    }

    private var amount: Decimal? {
        guard let value = MoneyText.parse(amountText), value > 0 else { return nil }
        return value
    }

    private var isValid: Bool {
        guard amount != nil, !accountId.isEmpty else { return false }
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
                    MoneyField(title: "Jumlah (Rp)", text: $amountText)
                    accountPicker(kind == "transfer" ? "Dari rekening" : "Rekening", selection: $accountId)
                    if kind == "transfer" {
                        accountPicker("Ke rekening", selection: $toAccountId)
                        MoneyField(title: "Biaya admin (opsional)", text: $feeText)
                    } else {
                        Picker("Kategori", selection: $categoryId) {
                            Text("Pilih").tag("")
                            ForEach(categories) { Text($0.name).tag($0.id) }
                        }
                    }
                    DatePicker("Tanggal", selection: $date)
                    TextField("Keterangan (opsional)", text: $note)
                }
                .disabled(unconfirmed != nil || isSaved)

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
            .navigationTitle("Transaksi Baru")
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
            .onChange(of: photo) { Task { await loadPhoto() } }
            .task { await loadReference() }
        }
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
            if accountId.isEmpty { accountId = data.accounts.first?.id ?? "" }
        } catch {
            message = error.localizedDescription
        }
    }

    private func loadPhoto() async {
        guard let photo, let data = try? await photo.loadTransferable(type: Data.self) else { return }
        jpeg = ImageCompression.jpeg(from: data)
        message = jpeg == nil ? "Foto tidak bisa dipakai." : nil
    }

    private func save() async {
        guard let amount else { return }
        let isTransfer = kind == "transfer"
        let entry = unconfirmed ?? EntryRequest(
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
        isBusy = true
        defer { isBusy = false }
        if !isSaved {
            do {
                let _: OKResponse = try await session.call("POST", "entries", body: entry)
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
                message = "Transaksi tersimpan, tetapi foto gagal diunggah: \(error.localizedDescription) Tekan Simpan untuk mencoba lagi."
                return
            }
        }
        dismiss()
    }
}
