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
    @State private var googleClientId: String?

    var body: some View {
        NavigationStack {
            AuthScreen {
                Text("Masuk").font(.title3.bold()).frame(maxWidth: .infinity, alignment: .leading)
                if let googleClientId {
                    GoogleSection(title: "Masuk dengan Google", clientId: googleClientId,
                                  isBusy: $isBusy, message: $message)
                }
                AuthField(title: "Email") {
                    TextField("Email", text: $email, prompt: Text(verbatim: String(localized: "nama@email.com")))
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
                PasswordField(text: $password)
                Link("Lupa kata sandi?", destination: session.server.appending(path: "forgot-password"))
                    .font(.subheadline.weight(.medium))
                    .frame(maxWidth: .infinity, alignment: .trailing)
                if let message = message ?? session.notice {
                    Text(message).font(.subheadline).foregroundStyle(Theme.negative)
                }
                PrimaryButton(title: "Masuk", isBusy: isBusy) { Task { await signIn() } }
                    .disabled(isBusy || email.isEmpty || password.isEmpty)
                    .opacity(email.isEmpty || password.isEmpty ? 0.5 : 1)
                // Cadangan untuk akun Google selama tombol Google asli belum diaktifkan di server.
                if offersWeb, googleClientId == nil {
                    Button("Masuk lewat web (termasuk Google)") { Task { await signInOnWeb() } }
                        .font(.subheadline)
                        .disabled(isBusy)
                }
                HStack(spacing: 4) {
                    Text("Belum punya akun?").foregroundStyle(Theme.textSecondary)
                    NavigationLink("Daftar gratis") { RegisterView(googleClientId: googleClientId) }
                        .fontWeight(.semibold)
                }
                .font(.subheadline)
            }
            .toolbar(.hidden, for: .navigationBar)
            .task {
                googleClientId = await session.googleClientId()
                offersWeb = await session.supportsWebSignIn()
            }
        }
    }

    private func signIn() async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await session.signIn(email: email, password: password, deviceName: UIDevice.current.deviceName)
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
                using: attempt.authorizeURL(server: session.server, deviceName: UIDevice.current.deviceName),
                callbackURLScheme: WebSignIn.callbackScheme,
                preferredBrowserSession: .ephemeral)
            try await session.signIn(code: attempt.code(from: callback), verifier: attempt.verifier)
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
        } catch {
            message = error.localizedDescription
        }
    }
}
