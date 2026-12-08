import SwiftUI

/// Antrean transaksi yang belum terkirim.
struct PendingView: View {
    @Environment(Session.self) private var session
    @State private var removing: QueuedEntry?

    var body: some View {
        List {
            if session.pending.isEmpty {
                Text("Semua transaksi sudah terkirim.").foregroundStyle(Theme.textSecondary)
            }
            ForEach(session.pending) { item in
                VStack(alignment: .leading, spacing: 2) {
                    LabeledContent(item.request.description ?? DraftKind(rawValue: item.request.kind)?.title ?? "Transaksi",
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
            if !session.pending.isEmpty {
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
}

/// Baris status di Ringkasan: hanya muncul bila ada yang perlu diketahui.
struct OfflineStatus: View {
    @Environment(Session.self) private var session

    var body: some View {
        if session.isOffline || !session.pending.isEmpty {
            Section {
                if session.isOffline {
                    Label("Tidak tersambung. Menampilkan data tersimpan terakhir.", systemImage: "wifi.slash")
                        .foregroundStyle(Theme.warning)
                }
                if !session.pending.isEmpty {
                    NavigationLink {
                        PendingView()
                    } label: {
                        Label("Menunggu dikirim", systemImage: "tray.and.arrow.up").badge(session.pending.count)
                    }
                }
            }
        }
    }
}
