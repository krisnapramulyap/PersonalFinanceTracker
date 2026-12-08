import SwiftUI

struct TransactionDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let transaction: Transaction

    @State private var version: String?
    @State private var isStale = false
    /// Server tidak terjangkau: ubah/hapus diantre.
    @State private var isUnreachable = false
    @State private var refunds: RefundList?
    @State private var files: [Attachment] = []
    @State private var preview: Attachment?
    @State private var message: String?
    @State private var isEditing = false
    @State private var isRefunding = false
    @State private var isDuplicating = false
    @State private var isConfirmingDelete = false
    @State private var pendingRefund: Refund?

    var body: some View {
        List {
            Section {
                LabeledContent("Jumlah", value: (transaction.kind.isInflow ? "+" : "−") + Format.money(transaction.amount))
                LabeledContent("Jenis", value: transaction.isRefund ? String(localized: "Refund") : transaction.kind.title)
                LabeledContent("Tanggal", value: Format.day(transaction.occurredAt))
                LabeledContent("Rekening", value: transaction.accountName)
                if let category = transaction.categoryName { LabeledContent("Kategori", value: category) }
                if let note = transaction.note, !note.isEmpty { LabeledContent("Catatan", value: note) }
            }
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            if isStale {
                Text("Transaksi ini sudah berubah di perangkat lain. Kembali dan muat ulang daftar.")
                    .foregroundStyle(Theme.warning)
            }
            if let refunds {
                Section("Refund") {
                    ForEach(refunds.refunds) { refund in
                        LabeledContent("\(Format.day(refund.occurredAt)) · \(refund.accountName)",
                                       value: "+" + Format.money(refund.amount))
                            .swipeActions {
                                Button("Hapus", systemImage: "trash") { pendingRefund = refund }.tint(.red)
                            }
                    }
                    if refunds.remaining > 0 {
                        Button("Catat refund (sisa \(Format.money(refunds.remaining)))") { isRefunding = true }
                    } else {
                        Text("Sudah direfund penuh.").foregroundStyle(Theme.textSecondary)
                    }
                }
            }
            if !files.isEmpty {
                Section("Lampiran") {
                    ForEach(files) { file in
                        Button(file.fileName ?? String(localized: "Lampiran"), systemImage: "paperclip") { preview = file }
                            .swipeActions {
                                Button("Hapus", systemImage: "trash") { Task { await remove(file) } }.tint(.red)
                            }
                    }
                }
            }
            if isUnreachable {
                Text("Tidak tersambung. Ubah atau hapus akan dikirim saat tersambung lagi.")
                    .foregroundStyle(Theme.warning)
            }
            if isWaiting {
                NavigationLink("Ada perubahan yang menunggu dikirim") { PendingView() }
            } else if transaction.isDebt {
                Text("Transaksi utang/piutang dikelola dari fitur utang.").foregroundStyle(Theme.textSecondary)
            } else {
                Section {
                    if transaction.isEditable {
                        Button("Ubah") { isEditing = true }.disabled(version == nil && !isUnreachable)
                        Button("Catat lagi") { isDuplicating = true }
                    }
                    Button("Hapus", role: .destructive) { isConfirmingDelete = true }
                        .disabled(!transaction.kind.isTransfer && version == nil && !isUnreachable)
                        .confirmationDialog("Hapus transaksi ini?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                            Button("Hapus", role: .destructive) { Task { await delete() } }
                        } message: {
                            Text(transaction.kind.isTransfer ? String(localized: "Transfer dihapus beserta pasangannya.") : Format.money(transaction.amount))
                        }
                }
            }
        }
        .navigationTitle(transaction.title)
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .sheet(isPresented: $isEditing) {
            // Setelah tersimpan, kembali ke daftar yang memuat data baru.
            EditTransactionView(transaction: transaction, version: version) { dismiss() }
        }
        .sheet(isPresented: $isRefunding) {
            RefundFormView(original: transaction, remaining: refunds?.remaining ?? 0)
        }
        .sheet(isPresented: $isDuplicating) {
            if let preset = EntryPreset(duplicating: transaction) { EntryFormView(preset: preset) }
        }
        .sheet(item: $preview) { AttachmentPreview(attachment: $0) }
        .confirmationDialog("Hapus refund ini?",
                            isPresented: Binding(get: { pendingRefund != nil }, set: { if !$0 { pendingRefund = nil } }),
                            titleVisibility: .visible, presenting: pendingRefund) { refund in
            Button("Hapus refund \(Format.money(refund.amount))", role: .destructive) { Task { await remove(refund) } }
        }
        .task(id: session.dataVersion) { await load() }
    }

    private var isWaiting: Bool { session.changes.contains { $0.id == transaction.id } }

    private func load() async {
        do {
            isUnreachable = false
            if !transaction.isDebt && !transaction.kind.isTransfer {
                version = try await session.version(of: transaction)
                isStale = version == nil
            }
            if transaction.kind == .expense {
                refunds = try await session.call("GET", "transactions/\(transaction.id)/refunds")
            }
            let list: AttachmentList = try await session.call("GET", "transactions/\(transaction.id)/attachments")
            files = list.files
        } catch is CancellationError {
        } catch APIError.network(let reason) {
            // Hanya pemasukan/pengeluaran dengan isian lengkap yang bisa diantre.
            isUnreachable = !transaction.isDebt && !transaction.kind.isTransfer && transaction.fields != nil
            message = isUnreachable ? nil : reason
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete() async {
        do {
            if isUnreachable {
                try session.queueChange(transaction, update: nil)
                await session.flush()
            } else {
                do {
                    try await session.delete(transaction, ifVersion: version)
                } catch APIError.network(_) where !transaction.kind.isTransfer {
                    try session.queueChange(transaction, update: nil)
                }
            }
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }

    private func remove(_ refund: Refund) async {
        await write("refunds/\(refund.id)")
    }

    private func remove(_ file: Attachment) async {
        await write("attachments/\(file.id)")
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
}

private struct AttachmentPreview: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let attachment: Attachment
    @State private var image: UIImage?
    @State private var message: String?

    var body: some View {
        NavigationStack {
            Group {
                if let image {
                    ScrollView { Image(uiImage: image).resizable().scaledToFit() }
                } else if let message {
                    Text(message).padding()
                } else {
                    ProgressView()
                }
            }
            .toolbar { Button("Tutup") { dismiss() } }
            .task { await load() }
        }
    }

    private func load() async {
        guard attachment.mimeType.hasPrefix("image/") else {
            message = String(localized: "Pratinjau hanya untuk gambar. Buka berkas ini di web.")
            return
        }
        do {
            image = UIImage(data: try await session.raw("GET", "attachments/\(attachment.id)"))
            if image == nil { message = String(localized: "Gambar tidak bisa dibaca.") }
        } catch {
            message = error.localizedDescription
        }
    }
}
