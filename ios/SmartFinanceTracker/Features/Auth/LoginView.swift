import SwiftUI

struct LoginView: View {
    @Environment(Session.self) private var session
    @State private var server = ""
    @State private var email = ""
    @State private var password = ""
    @State private var message: String?
    @State private var isBusy = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Server") {
                    TextField("nama-app.vercel.app", text: $server)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
                Section("Akun") {
                    TextField("Email", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("Kata sandi", text: $password)
                        .textContentType(.password)
                }
                if let message = message ?? session.notice {
                    Text(message).foregroundStyle(Theme.negative)
                }
                Button(isBusy ? "Memproses…" : "Masuk") { Task { await signIn() } }
                    .disabled(isBusy || server.isEmpty || email.isEmpty || password.isEmpty)
            }
            .navigationTitle("Smart Finance")
            .screenStyle()
            .onAppear { server = session.serverAddress }
        }
    }

    private func signIn() async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await session.signIn(server: server, email: email, password: password,
                                     deviceName: "Smart Finance iOS · \(UIDevice.current.model)")
        } catch {
            message = error.localizedDescription
        }
    }
}
