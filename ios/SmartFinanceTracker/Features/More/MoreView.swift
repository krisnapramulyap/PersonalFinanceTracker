import SwiftUI

struct MoreView: View {
    @Environment(Session.self) private var session
    @Environment(AppLock.self) private var lock
    @State private var message: String?
    @State private var isConfirmingSignOut = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    NavigationLink("Kategori") { CategoriesView() }
                    NavigationLink("Kotak masuk bank") { EmailView() }
                }
                Section("AI") {
                    NavigationLink("Asisten keuangan") { AssistantView() }
                    NavigationLink("AI (Gemini)") { AISettingsView() }
                }
                Section("Keamanan") {
                    Toggle("Kunci dengan Face ID / kode sandi", isOn: Binding(
                        get: { lock.isEnabled },
                        set: { value in Task { message = await lock.setEnabled(value) } }))
                    if let message {
                        Text(message).font(.footnote).foregroundStyle(Theme.negative)
                    }
                    NavigationLink("Perangkat & sesi") { DevicesView() }
                }
                Button("Keluar", role: .destructive) { isConfirmingSignOut = true }
                    .confirmationDialog("Keluar dari akun?", isPresented: $isConfirmingSignOut, titleVisibility: .visible) {
                        Button("Keluar", role: .destructive) { Task { await session.signOut() } }
                    }
            }
            .navigationTitle("Lainnya")
            .screenStyle()
        }
    }
}
