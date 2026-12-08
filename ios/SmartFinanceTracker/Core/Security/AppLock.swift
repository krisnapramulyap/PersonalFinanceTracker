import LocalAuthentication
import Observation
import SwiftUI

/// Kunci aplikasi opsional (Face ID / Touch ID, dengan kode sandi sebagai cadangan).
@MainActor
@Observable
final class AppLock {
    private static let key = "appLockEnabled"

    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private let canAuthenticate: () -> Bool
    @ObservationIgnored private let authenticate: (String) async -> Bool
    @ObservationIgnored private var shouldPrompt = true

    private(set) var isEnabled: Bool
    private(set) var isLocked: Bool
    /// Menutupi isi saat aplikasi tidak aktif (mis. di pemilih aplikasi).
    private(set) var isObscured = false

    var showsShield: Bool { isEnabled && (isLocked || isObscured) }

    init(defaults: UserDefaults = .standard,
         canAuthenticate: @escaping () -> Bool = AppLock.deviceCanAuthenticate,
         authenticate: @escaping (String) async -> Bool = AppLock.deviceAuthenticate) {
        self.defaults = defaults
        self.canAuthenticate = canAuthenticate
        self.authenticate = authenticate
        let enabled = defaults.bool(forKey: Self.key)
        isEnabled = enabled
        isLocked = enabled
    }

    /// Mengaktifkan maupun mematikan kunci butuh autentikasi. Mengembalikan pesan bila gagal.
    func setEnabled(_ enabled: Bool) async -> String? {
        guard enabled != isEnabled else { return nil }
        guard canAuthenticate() else { return String(localized: "Atur kode sandi atau Face ID di Pengaturan perangkat dulu.") }
        guard await authenticate(enabled ? String(localized: "Aktifkan kunci aplikasi") : String(localized: "Matikan kunci aplikasi")) else { return nil }
        store(enabled)
        return nil
    }

    func sceneChanged(to phase: ScenePhase) async {
        switch phase {
        case .background:
            isLocked = isEnabled
            isObscured = true
            shouldPrompt = true
        case .inactive:
            isObscured = true
        case .active:
            isObscured = false
            // Hanya sekali per kembali: dialog yang dibatalkan juga memicu .active.
            if isLocked && shouldPrompt {
                shouldPrompt = false
                await unlock()
            }
        @unknown default:
            break
        }
    }

    func unlock() async {
        // Kode sandi perangkat sudah dihapus: tidak ada yang bisa diperiksa.
        guard canAuthenticate() else { return store(false) }
        if await authenticate(String(localized: "Buka Smart Finance")) { isLocked = false }
    }

    /// Dipanggil saat keluar akun.
    func reset() {
        store(false)
    }

    private func store(_ enabled: Bool) {
        defaults.set(enabled, forKey: Self.key)
        isEnabled = enabled
        isLocked = false
    }

    nonisolated static func deviceCanAuthenticate() -> Bool {
        LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
    }

    nonisolated static func deviceAuthenticate(_ reason: String) async -> Bool {
        (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)) ?? false
    }
}
