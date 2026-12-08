import AuthenticationServices
import SwiftUI

struct LoginView: View {
    @Environment(Session.self) private var session
    @Environment(\.webAuthenticationSession) private var webAuthentication
    @State private var email = ""
    @State private var password = ""
    @State private var message: String?
    @State private var isBusy = false
    @State private var offersWeb = false

    private var deviceName: String { "Smart Finance iOS · \(UIDevice.current.model)" }

    var body: some View {
        NavigationStack {
            Form {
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
                    .disabled(isBusy || email.isEmpty || password.isEmpty)
                Section {
                    if offersWeb {
                        Button("Masuk lewat web (termasuk Google)") { Task { await signInOnWeb() } }
                            .disabled(isBusy)
                    }
                    Link("Lupa kata sandi?", destination: session.server.appending(path: "forgot-password"))
                }
            }
            .navigationTitle("Smart Finance")
            .screenStyle()
            .task { offersWeb = await session.supportsWebSignIn() }
        }
    }

    private func signIn() async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await session.signIn(email: email, password: password, deviceName: deviceName)
        } catch {
            message = error.localizedDescription
        }
    }

    private func signInOnWeb() async {
        isBusy = true
        defer { isBusy = false }
        let attempt = WebSignIn()
        do {
            // Sesi browser terpisah: tidak berbagi cookie dengan Safari.
            let callback = try await webAuthentication.authenticate(
                using: attempt.authorizeURL(server: session.server, deviceName: deviceName),
                callbackURLScheme: WebSignIn.callbackScheme,
                preferredBrowserSession: .ephemeral)
            try await session.signIn(code: attempt.code(from: callback), verifier: attempt.verifier)
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
        } catch {
            message = error.localizedDescription
        }
    }
}
