import SwiftUI

/// Antrean transaksi yang belum terkirim.
struct PendingView: View {
    @Environment(Session.self) private var session
    @State private var removing: QueuedEntry?

    var body: some View {
        List {
            if session.pending.isEmpty && session.changes.isEmpty {
                Text("Semua transaksi sudah terkirim.").foregroundStyle(Theme.textSecondary)
            }
            ForEach(session.pending) { item in
                VStack(alignment: .leading, spacing: 2) {
                    LabeledContent(item.request.description ?? DraftKind(rawValue: item.request.kind)?.title ?? String(localized: "Transaksi"),
                                   value: Format.money(item.request.amount))
                    Text("\(DraftKind(rawValue: item.request.kind)?.title ?? item.request.kind) · \(Format.day(item.request.occurredAt))")
                        .font(.caption).foregroundStyle(Theme.textSecondary)
                    if let space = item.workspaceId, let active = session.activeWorkspaceId, space != active {
                        Text("Menunggu: pindah ke ruang tempat transaksi ini dicatat.")
                            .font(.caption).foregroundStyle(Theme.warning)
                    }
                    if let error = item.error {
                        Text("Ditolak: \(error)").font(.caption).foregroundStyle(Theme.negative)
                    }
                }
                .swipeActions {
                    Button("Hapus", systemImage: "trash") { removing = item }.tint(.red)
                }
            }
            if !session.changes.isEmpty {
                Section("Ubah & hapus") {
                    ForEach(session.changes) { change in changeRow(change) }
                }
            }
            if session.waitingCount > 0 {
                Button(session.isFlushing ? "Mengirim…" : "Kirim sekarang") { Task { await session.flush() } }
                    .disabled(session.isFlushing)
            }
        }
        .navigationTitle("Menunggu dikirim")
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .confirmationDialog("Hapus dari antrean?", isPresented: Binding(
            get: { removing != nil }, set: { if !$0 { removing = nil } }),
                            titleVisibility: .visible, presenting: removing) { item in
            Button("Hapus", role: .destructive) { session.discard(item) }
        } message: { _ in
            Text("Transaksi ini tidak akan dikirim. Bila sebelumnya sempat sampai ke server, catatannya tetap ada di riwayat.")
        }
    }

    private func changeRow(_ change: QueuedChange) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            LabeledContent(change.title, value: Format.money(change.update?.amount ?? change.base.amount))
            Text(change.update == nil ? "Menunggu dihapus" : "Menunggu diubah")
                .font(.caption).foregroundStyle(Theme.textSecondary)
            if let space = change.workspaceId, let active = session.activeWorkspaceId, space != active {
                Text("Menunggu: pindah ke ruang tempat transaksi ini dicatat.")
                    .font(.caption).foregroundStyle(Theme.warning)
            }
            if let error = change.error {
                Text("Ditolak: \(error)").font(.caption).foregroundStyle(Theme.negative)
            }
            if change.isConflict {
                if let current = change.current {
                    Text("Sudah diubah di tempat lain (\(current.differences(from: change.base).joined(separator: ", "))). Sekarang: \(Format.money(current.amount)), \(Format.day(current.occurredAt))\(current.description.map { ", \($0)" } ?? "").")
                        .font(.caption).foregroundStyle(Theme.warning)
                    Button(change.update == nil ? "Tetap hapus" : "Pakai perubahan saya") {
                        Task { await session.overwrite(change) }
                    }
                    .font(.footnote)
                } else {
                    Text("Transaksi ini sudah dihapus di tempat lain.")
                        .font(.caption).foregroundStyle(Theme.warning)
                }
            }
            Button("Batalkan perubahan", role: .destructive) { session.discard(change) }
                .font(.footnote)
        }
        .buttonStyle(.borderless)
    }
}

/// Baris status di Ringkasan: hanya muncul bila ada yang perlu diketahui.
struct OfflineStatus: View {
    @Environment(Session.self) private var session

    var body: some View {
        if session.isOffline || session.waitingCount > 0 {
            Section {
                if session.isOffline {
                    Label("Tidak tersambung. Menampilkan data tersimpan terakhir.", systemImage: "wifi.slash")
                        .foregroundStyle(Theme.warning)
                }
                if session.waitingCount > 0 {
                    NavigationLink {
                        PendingView()
                    } label: {
                        Label("Menunggu dikirim", systemImage: "tray.and.arrow.up").badge(session.waitingCount)
                    }
                }
            }
        }
    }
}
