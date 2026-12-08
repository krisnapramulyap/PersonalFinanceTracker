import SwiftUI

struct AccountDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let account: Account

    @State private var current: Account?
    @State private var adjustments: [AccountAdjustment] = []
    @State private var message: String?
    @State private var isEditing = false
    @State private var isAdjusting = false
    @State private var isConfirmingDelete = false

    private var shown: Account { current ?? account }

    var body: some View {
        List {
            Section {
                LabeledContent("Saldo", value: Format.money(shown.balance))
                LabeledContent("Jenis", value: shown.typeTitle)
                if let pockets = shown.pocketsTotal, pockets > 0, let free = shown.unallocated {
                    LabeledContent("Di Pocket", value: Format.money(pockets))
                    LabeledContent("Belum dialokasikan", value: Format.money(free))
                }
            }
            Section {
                if shown.type == "credit" {
                    NavigationLink("Kartu, penyisihan & pembayaran") { CardView(account: shown) }
                } else {
                    NavigationLink("Pocket") { PocketListView(accountId: shown.id) }
                    if let over = shown.overallocated, over > 0 {
                        Text("Alokasi melebihi saldo sebesar \(Format.money(over)).").foregroundStyle(Theme.warning)
                    }
                }
            }
            if !adjustments.isEmpty {
                Section {
                    ForEach(adjustments) { item in
                        LabeledContent(Format.day(item.createdAt),
                                       value: (item.diff > 0 ? "+" : "−") + Format.money(abs(item.diff)))
                    }
                } header: {
                    Text("Riwayat penyesuaian saldo")
                } footer: {
                    Text("Catatan saja: penyesuaian bukan pemasukan atau pengeluaran.")
                }
            }
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            Section {
                Button("Ubah nama atau jenis") { isEditing = true }
                if shown.type != "credit" && shown.active {
                    Button("Sesuaikan saldo") { isAdjusting = true }
                }
                Button(shown.active ? "Nonaktifkan" : "Aktifkan lagi") {
                    Task { await setActive(!shown.active) }
                }
                Button("Hapus rekening", role: .destructive) { isConfirmingDelete = true }
                    .confirmationDialog("Hapus rekening \(shown.name)?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                        Button("Hapus", role: .destructive) { Task { await delete() } }
                    } message: {
                        Text("Hanya rekening yang belum pernah dipakai yang bisa dihapus.")
                    }
            }
        }
        .navigationTitle(shown.name)
        .screenStyle()
        .sheet(isPresented: $isEditing) { AccountFormView(account: shown) }
        .sheet(isPresented: $isAdjusting) { AdjustBalanceView(account: shown) }
        .task(id: session.dataVersion) { await load() }
    }

    private func load() async {
        // Bila rekening baru saja dihapus, jawaban 404 diabaikan.
        if let detail: AccountDetail = try? await session.call("GET", "accounts/\(account.id)") {
            current = detail.account
        }
        if let history: AccountAdjustmentList = try? await session.call("GET", "accounts/\(account.id)/adjustments") {
            adjustments = history.adjustments
        }
    }

    private func setActive(_ active: Bool) async {
        do {
            let _: OKResponse = try await session.call("PATCH", "accounts/\(account.id)", body: AccountChange(isActive: active))
            message = nil
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete() async {
        do {
            let _: OKResponse = try await session.call("DELETE", "accounts/\(account.id)")
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}
