import SwiftUI

/// Pemilih ruang keuangan (Pribadi, Bersama, Bisnis).
struct WorkspaceMenu: View {
    @Environment(Session.self) private var session
    let state: WorkspaceState?
    @State private var message: String?

    var body: some View {
        Menu {
            ForEach(state?.list ?? []) { workspace in
                Button {
                    Task { await select(workspace) }
                } label: {
                    Label(workspace.title,
                          systemImage: workspace.id == state?.active.id ? "checkmark" : workspace.icon)
                }
            }
        } label: {
            // Teks langsung: Label di toolbar hanya menampilkan ikon.
            HStack(spacing: 4) {
                Image(systemName: state?.active.icon ?? "person")
                Text(state?.active.title ?? String(localized: "Ruang"))
            }
        }
        .disabled(state == nil)
        .alert("Ruang keuangan", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(message ?? "")
        }
    }

    private func select(_ workspace: Workspace) async {
        guard workspace.id != state?.active.id else { return }
        do {
            try await session.switchWorkspace(to: workspace.id)
        } catch {
            message = error.localizedDescription
        }
    }
}
