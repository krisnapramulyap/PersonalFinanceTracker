import AuthenticationServices
import SwiftUI

/// Kerangka layar masuk dan daftar: kepala hijau berlogo, formulir dalam kartu (sama dengan web).
struct AuthScreen<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                VStack(spacing: 10) {
                    BrandMark()
                        .frame(width: 48, height: 48)
                        .frame(width: 80, height: 80)
                        .background(.white.opacity(0.15), in: RoundedRectangle(cornerRadius: 24))
                        .accessibilityHidden(true)
                    Text(verbatim: "Smart Finance Tracker")
                        .font(.title2.bold())
                    Text("Catat keuangan cukup dengan mengetik, bicara, atau foto struk.")
                        .font(.subheadline)
                        .multilineTextAlignment(.center)
                        .opacity(0.85)
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 32)
                .padding(.top, 32)
                .padding(.bottom, 72)
                .frame(maxWidth: .infinity)
                .background(alignment: .bottom) {
                    UnevenRoundedRectangle(bottomLeadingRadius: 36, bottomTrailingRadius: 36)
                        .fill(Theme.hero)
                        .padding(.top, -600)
                }

                VStack(spacing: 14) { content }
                    .padding(22)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 24))
                    .shadow(color: .black.opacity(0.10), radius: 18, y: 8)
                    .padding(.horizontal, 20)
                    .padding(.top, -44)

                Label("Data Anda hanya dapat diakses oleh akun Anda.", systemImage: "checkmark.shield")
                    .font(.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .padding(24)
            }
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.background)
    }
}

/// Tanda "S" bertitik dari ikon aplikasi (kanvas 64×64 seperti di web).
private struct BrandMark: View {
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 64, y: size.height / 64)
            var path = Path()
            path.move(to: CGPoint(x: 42, y: 18))
            path.addLine(to: CGPoint(x: 25, y: 18))
            path.addQuadCurve(to: CGPoint(x: 19, y: 24), control: CGPoint(x: 19, y: 18))
            path.addLine(to: CGPoint(x: 19, y: 26))
            path.addQuadCurve(to: CGPoint(x: 25, y: 32), control: CGPoint(x: 19, y: 32))
            path.addLine(to: CGPoint(x: 39, y: 32))
            path.addQuadCurve(to: CGPoint(x: 45, y: 38), control: CGPoint(x: 45, y: 32))
            path.addLine(to: CGPoint(x: 45, y: 40))
            path.addQuadCurve(to: CGPoint(x: 39, y: 46), control: CGPoint(x: 45, y: 46))
            path.addLine(to: CGPoint(x: 20, y: 46))
            context.stroke(path, with: .color(.white), style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round))
            context.fill(Path(ellipseIn: CGRect(x: 42.5, y: 13.5, width: 9, height: 9)), with: .color(.white))
        }
    }
}

/// Kolom isian berlabel di dalam kartu.
struct AuthField<Input: View>: View {
    let title: LocalizedStringKey
    @ViewBuilder var input: Input

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.subheadline.weight(.medium))
            input
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(Theme.background, in: RoundedRectangle(cornerRadius: 12))
        }
    }
}

/// Kata sandi dengan tombol lihat/sembunyikan, seperti di web.
struct PasswordField: View {
    @Binding var text: String
    var isNew = false
    @State private var isVisible = false

    var body: some View {
        AuthField(title: "Kata sandi") {
            HStack {
                Group {
                    if isVisible {
                        TextField("Kata sandi", text: $text)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    } else {
                        SecureField("Kata sandi", text: $text)
                    }
                }
                .textContentType(isNew ? .newPassword : .password)
                Button { isVisible.toggle() } label: {
                    Image(systemName: isVisible ? "eye.slash" : "eye")
                        .foregroundStyle(Theme.textSecondary)
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel(isVisible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi")
            }
        }
    }
}

struct PrimaryButton: View {
    let title: LocalizedStringKey
    let isBusy: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Group {
                if isBusy { ProgressView().tint(.white) } else { Text(title).fontWeight(.semibold) }
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(Theme.hero, in: RoundedRectangle(cornerRadius: 14))
        }
    }
}

/// Tombol Google + pemisah "atau"; tidak tampil bila server belum mengaktifkannya.
struct GoogleSection: View {
    let title: LocalizedStringKey
    let clientId: String
    @Binding var isBusy: Bool
    @Binding var message: String?
    @Environment(Session.self) private var session
    @Environment(\.webAuthenticationSession) private var webAuthentication

    var body: some View {
        Button { Task { await signIn() } } label: {
            HStack(spacing: 10) {
                Text(verbatim: "G").font(.title3.bold()).foregroundStyle(Theme.transfer)
                Text(title).fontWeight(.semibold).foregroundStyle(Color.primary)
            }
            .frame(maxWidth: .infinity, minHeight: 50)
            .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Theme.muted, lineWidth: 1.5))
            .contentShape(Rectangle())
        }
        .disabled(isBusy)
        HStack {
            Rectangle().fill(Theme.muted).frame(height: 1)
            Text("atau").font(.caption).foregroundStyle(Theme.textSecondary)
            Rectangle().fill(Theme.muted).frame(height: 1)
        }
    }

    private func signIn() async {
        isBusy = true
        defer { isBusy = false }
        let attempt = GoogleSignIn(clientId: clientId)
        do {
            let callback = try await webAuthentication.authenticate(
                using: attempt.authorizeURL, callbackURLScheme: attempt.callbackScheme)
            try await session.signIn(google: attempt, code: attempt.code(from: callback),
                                     deviceName: UIDevice.current.deviceName)
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
        } catch {
            message = error.localizedDescription
        }
    }
}

extension UIDevice {
    var deviceName: String { "Smart Finance iOS · \(model)" }
}
