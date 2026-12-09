import SwiftUI

/// Daftar akun: kolom dan aturan sama dengan halaman daftar di web.
struct RegisterView: View {
    let googleClientId: String?
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var message: String?
    @State private var isBusy = false

    private var isIncomplete: Bool { name.trimmed.isEmpty || email.trimmed.isEmpty || password.isEmpty }

    var body: some View {
        AuthScreen {
            Text("Buat akun").font(.title3.bold()).frame(maxWidth: .infinity, alignment: .leading)
            if let googleClientId {
                GoogleSection(title: "Daftar dengan Google", clientId: googleClientId,
                              isBusy: $isBusy, message: $message)
            }
            AuthField(title: "Nama") {
                TextField("Nama panggilan", text: $name).textContentType(.name)
            }
            AuthField(title: "Email") {
                TextField("Email", text: $email, prompt: Text(verbatim: String(localized: "nama@email.com")))
                    .textContentType(.username)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            }
            PasswordField(text: $password, isNew: true)
            Text("Minimal 8 karakter.")
                .font(.caption)
                .foregroundStyle(Theme.textSecondary)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let message {
                Text(message).font(.subheadline).foregroundStyle(Theme.negative)
            }
            PrimaryButton(title: "Daftar", isBusy: isBusy) { Task { await register() } }
                .disabled(isBusy || isIncomplete)
                .opacity(isIncomplete ? 0.5 : 1)
            HStack(spacing: 4) {
                Text("Sudah punya akun?").foregroundStyle(Theme.textSecondary)
                Button("Masuk") { dismiss() }.fontWeight(.semibold)
            }
            .font(.subheadline)
        }
        .toolbarBackground(.hidden, for: .navigationBar)
    }

    private func register() async {
        guard password.count >= 8 else {
            message = String(localized: "Kata sandi minimal 8 karakter.")
            return
        }
        isBusy = true
        defer { isBusy = false }
        do {
            try await session.register(name: name.trimmed, email: email.trimmed, password: password,
                                       deviceName: UIDevice.current.deviceName)
        } catch {
            message = error.localizedDescription
        }
    }
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
