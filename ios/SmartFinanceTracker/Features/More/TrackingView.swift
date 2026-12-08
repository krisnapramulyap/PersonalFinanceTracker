import SwiftUI

struct TrackingView: View {
    @Environment(Session.self) private var session
    @State private var state: TrackingState?
    @State private var message: String?
    @State private var isBusy = false

    private static let modes = [("simple", "Ringkas"), ("standard", "Standar"), ("advanced", "Lengkap")]
    private static let modules = [
        ("budgets", "Anggaran"), ("savings", "Target tabungan"), ("debts", "Utang & piutang"), ("bills", "Tagihan"),
        ("subscriptions", "Langganan"), ("investments", "Investasi"), ("reports", "Laporan"),
        ("inbox", "Kotak masuk bank"), ("import", "Impor mutasi"), ("assistant", "Asisten keuangan"),
    ]
    private static let widgetNames = [
        "networth": "Kekayaan & arus periode", "by_category": "Pengeluaran per kategori", "recent": "Transaksi terbaru",
    ]

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let state {
                Section {
                    Picker("Mode", selection: Binding(
                        get: { state.trackingMode },
                        set: { value in save(TrackingPatch(trackingMode: value)) })) {
                        ForEach(Self.modes, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    .pickerStyle(.segmented)
                } footer: {
                    Text("Hanya mengatur apa yang tampil. Data tidak pernah dihapus dan berlaku juga di web.")
                }
                Section("Menu") {
                    ForEach(Self.modules, id: \.0) { key, title in
                        Toggle(title, isOn: Binding(
                            get: { state.shows(key) },
                            set: { value in save(TrackingPatch(enabledModules: state.overrides(setting: key, to: value))) }))
                    }
                }
                Section {
                    ForEach(state.phoneOrder, id: \.id) { widget in
                        Toggle(Self.widgetNames[widget.id] ?? widget.id, isOn: Binding(
                            get: { widget.visible },
                            set: { value in
                                let next = state.phoneOrder.map { $0.id == widget.id ? WidgetPref(id: $0.id, visible: value) : $0 }
                                save(TrackingPatch(dashboardWidgets: state.widgets(replacingPhone: next)))
                            }))
                    }
                    .onMove { from, to in
                        var next = state.phoneOrder
                        next.move(fromOffsets: from, toOffset: to)
                        save(TrackingPatch(dashboardWidgets: state.widgets(replacingPhone: next)))
                    }
                } header: {
                    Text("Ringkasan")
                } footer: {
                    Text("Tekan Edit untuk mengubah urutan. Saldo likuid selalu tampil.")
                }
                Button("Kembalikan bawaan mode") { save(TrackingPatch(enabledModules: [:], resetsWidgets: true)) }
            } else if message == nil {
                ProgressView()
            }
        }
        .disabled(isBusy)
        .navigationTitle("Mode pelacakan")
        .toolbar { EditButton() }
        .screenStyle()
        .task { await load() }
    }

    private func load() async {
        do {
            state = try await session.call("GET", "preferences/tracking")
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func save(_ patch: TrackingPatch) {
        Task {
            isBusy = true
            defer { isBusy = false }
            do {
                state = try await session.call("PATCH", "preferences/tracking", body: patch)
                message = nil
                session.dataChanged()
            } catch {
                message = error.localizedDescription
            }
        }
    }
}
