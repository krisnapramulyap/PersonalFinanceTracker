import SwiftUI

struct AISettingsView: View {
    @Environment(Session.self) private var session
    @State private var keyText = ""
    @State private var models: [String] = []
    @State private var server: AIKeyStatus?
    @State private var message: String?
    @State private var isBusy = false
    @State private var isConfirmingDelete = false

    var body: some View {
        @Bindable var ai = session.ai
        Form {
            Section {
                Toggle("Gunakan AI (Gemini)", isOn: $ai.isEnabled)
            } footer: {
                Text("Opsional. Mencatat, struk, dan suara tetap berjalan tanpa AI. Biaya dan kuota mengikuti akun Google Anda.")
            }

            Section {
                Picker("Simpan kunci", selection: $ai.mode) {
                    Text("Di server (sama dengan web)").tag(AIKeyMode.synced)
                    Text("Di perangkat ini").tag(AIKeyMode.device)
                }
                LabeledContent("Status", value: status)
                SecureField("Tempel kunci API Anda", text: $keyText)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .textContentType(.password)
                Button(isBusy ? "Memeriksa…" : "Uji & simpan") { Task { await save() } }
                    .disabled(isBusy || !AISettings.isValidKey(keyText.trimmingCharacters(in: .whitespacesAndNewlines))
                              || (ai.mode == .synced && server?.available != true))
                if ai.hasDeviceKey, server?.available == true {
                    Button("Pindahkan kunci ke server") { Task { await moveToServer() } }
                        .disabled(isBusy)
                }
                if hasKey {
                    Button("Hapus kunci", role: .destructive) { isConfirmingDelete = true }
                        .confirmationDialog("Hapus kunci Gemini?", isPresented: $isConfirmingDelete, titleVisibility: .visible) {
                            Button("Hapus", role: .destructive) { Task { await delete() } }
                        }
                }
                if let message {
                    Text(message).font(.footnote)
                }
            } header: {
                Text("Kunci Gemini")
            } footer: {
                Text(ai.mode == .device
                     ? "Disimpan di Keychain dan dikirim lewat server kami ke Google hanya saat dipakai, tanpa disimpan."
                     : "Disimpan terenkripsi di server dan tidak pernah dikirim kembali ke perangkat.")
            }

            if ai.mode == .device, !models.isEmpty {
                Section {
                    Picker("Model", selection: $ai.model) {
                        Text("Bawaan server").tag(String?.none)
                        ForEach(models, id: \.self) { Text($0).tag(Optional($0)) }
                    }
                }
            }

            Section {
                Toggle("Kirim foto struk ke AI", isOn: $ai.sendsPhotos)
            } header: {
                Text("Privasi")
            } footer: {
                Text("Kalimat dikirim hanya bila tidak terbaca di perangkat. Asisten mengirim angka ringkasan, bukan rincian transaksi.")
            }

            Section("Cara mendapatkan kunci") {
                Text("Masuk ke Google AI Studio, buat API key, lalu salin ke kolom di atas.")
                Link("Buka Google AI Studio", destination: URL(string: "https://aistudio.google.com/apikey")!)
            }
        }
        .screenStyle()
        .navigationTitle("AI (Gemini)")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            server = try? await session.call("GET", "ai/key")
            if let server { session.ai.adopt(server) }
        }
        .onChange(of: ai.mode) { message = nil }
    }

    private var hasKey: Bool {
        session.ai.mode == .device ? session.ai.hasDeviceKey : server?.stored == true
    }

    private var status: String {
        if session.ai.mode == .device {
            return session.ai.hasDeviceKey ? String(localized: "Tersimpan di perangkat") : String(localized: "Belum ada kunci")
        }
        guard let server else { return String(localized: "Belum diketahui") }
        if !server.available { return String(localized: "Belum diaktifkan di server") }
        return server.stored ? String(localized: "Tersimpan (…\(server.hint ?? ""))") : String(localized: "Belum ada kunci")
    }

    private func save() async {
        let key = keyText.trimmingCharacters(in: .whitespacesAndNewlines)
        isBusy = true
        defer { isBusy = false }
        message = nil
        do {
            let result = try await GeminiProvider(session: session).test(key: key)
            // Kuota habis berarti kuncinya sah, jadi tetap boleh disimpan.
            guard result.status == "ok" || result.status == "quota_exceeded" else {
                message = result.message
                return
            }
            models = result.models ?? []
            if session.ai.mode == .device {
                guard session.ai.saveDeviceKey(key) else {
                    message = String(localized: "Kunci tidak bisa disimpan di Keychain.")
                    return
                }
            } else {
                struct Body: Encodable { let key: String }
                let _: OKResponse = try await session.call("PUT", "ai/key", body: Body(key: key))
                server = try await session.call("GET", "ai/key")
            }
            keyText = ""
            session.ai.isEnabled = true
            message = String(localized: "\(result.message) Kunci disimpan.")
        } catch {
            message = error.localizedDescription
        }
    }

    /// Kunci yang baru ada di perangkat disimpan terenkripsi di server, lalu salinan perangkatnya dibuang.
    private func moveToServer() async {
        guard let key = session.ai.deviceKey else { return }
        isBusy = true
        defer { isBusy = false }
        message = nil
        do {
            struct Body: Encodable { let key: String }
            let _: OKResponse = try await session.call("PUT", "ai/key", body: Body(key: key))
            session.ai.deleteDeviceKey()
            session.ai.mode = .synced
            server = try await session.call("GET", "ai/key")
            message = String(localized: "Kunci dipindahkan ke server.")
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete() async {
        message = nil
        do {
            if session.ai.mode == .device {
                session.ai.deleteDeviceKey()
            } else {
                let _: OKResponse = try await session.call("DELETE", "ai/key")
                server = try await session.call("GET", "ai/key")
            }
            models = []
            message = String(localized: "Kunci dihapus.")
        } catch {
            message = error.localizedDescription
        }
    }
}
