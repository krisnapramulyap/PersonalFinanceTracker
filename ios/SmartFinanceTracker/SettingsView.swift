import SwiftUI

struct SettingsView: View {
    @Environment(Session.self) private var session

    var body: some View {
        NavigationStack {
            Form {
                LabeledContent("Server", value: session.serverAddress)
                Button("Keluar", role: .destructive) { Task { await session.signOut() } }
            }
            .navigationTitle("Pengaturan")
        }
    }
}
