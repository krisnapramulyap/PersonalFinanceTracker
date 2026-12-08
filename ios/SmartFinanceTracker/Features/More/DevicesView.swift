import SwiftUI

struct DevicesView: View {
    @Environment(Session.self) private var session
    @State private var devices: [DeviceSession]?
    @State private var message: String?
    @State private var pending: DeviceSession?
    @State private var isConfirmingAll = false

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let devices {
                Section {
                    ForEach(devices) { device in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(device.title + (device.current ? String(localized: " · perangkat ini") : ""))
                            Text("Terakhir aktif \(Format.day(device.lastUsedAt))")
                                .font(.caption)
                                .foregroundStyle(Theme.textSecondary)
                        }
                        .swipeActions {
                            if !device.current {
                                Button("Cabut", systemImage: "xmark.circle") { pending = device }.tint(.red)
                            }
                        }
                    }
                } footer: {
                    Text("Geser sebuah sesi untuk mencabutnya.")
                }
                if devices.contains(where: { !$0.current }) {
                    Button("Keluar dari semua perangkat lain", role: .destructive) { isConfirmingAll = true }
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Perangkat & sesi")
        .screenStyle()
        .refreshable { await load() }
        .task { await load() }
        .confirmationDialog("Cabut sesi ini?",
                            isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } }),
                            titleVisibility: .visible, presenting: pending) { device in
            Button("Cabut \(device.title)", role: .destructive) { Task { await revoke("auth/sessions/\(device.id)") } }
        }
        .confirmationDialog("Keluar dari semua perangkat lain?", isPresented: $isConfirmingAll, titleVisibility: .visible) {
            Button("Keluarkan semua", role: .destructive) { Task { await revoke("auth/sessions") } }
        }
    }

    private func load() async {
        do {
            let list: DeviceSessionList = try await session.call("GET", "auth/sessions")
            devices = list.sessions
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func revoke(_ path: String) async {
        do {
            let _: OKResponse = try await session.call("DELETE", path)
            await load()
        } catch {
            message = error.localizedDescription
        }
    }
}
