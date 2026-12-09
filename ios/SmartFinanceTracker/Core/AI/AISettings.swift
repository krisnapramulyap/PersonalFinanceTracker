import Foundation
import Observation
import Security

/// Tempat kunci Gemini mode perangkat. Kunci tidak pernah ditulis ke UserDefaults, log, atau cadangan.
protocol SecretStore {
    func load() -> String?
    @discardableResult func save(_ secret: String) -> Bool
    func clear()
}

struct KeychainSecretStore: SecretStore {
    private var base: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword,
         kSecAttrService: "SmartFinanceTracker",
         kSecAttrAccount: "gemini-api-key"]
    }

    func load() -> String? {
        var query = base
        query[kSecReturnData] = true
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    @discardableResult
    func save(_ secret: String) -> Bool {
        clear()
        var query = base
        query[kSecValueData] = Data(secret.utf8)
        query[kSecAttrAccessible] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
    }

    func clear() {
        SecItemDelete(base as CFDictionary)
    }
}

enum AIKeyMode: String {
    /// Kunci hanya di Keychain perangkat ini, dikirim per permintaan.
    case device
    /// Kunci disimpan terenkripsi di server, dipakai bersama web.
    case synced
}

@MainActor
@Observable
final class AISettings {
    @ObservationIgnored private let secrets: SecretStore
    @ObservationIgnored private let defaults: UserDefaults

    var isEnabled: Bool { didSet { defaults.set(isEnabled, forKey: "ai.enabled") } }
    var mode: AIKeyMode { didSet { defaults.set(mode.rawValue, forKey: "ai.mode") } }
    var model: String? { didSet { defaults.set(model, forKey: "ai.model") } }
    /// Bila mati, foto struk hanya dibaca di perangkat dan tidak dikirim ke Gemini.
    var sendsPhotos: Bool { didSet { defaults.set(sendsPhotos, forKey: "ai.photos") } }
    private(set) var hasDeviceKey: Bool

    init(secrets: SecretStore = KeychainSecretStore(), defaults: UserDefaults = .standard) {
        self.secrets = secrets
        self.defaults = defaults
        isEnabled = defaults.bool(forKey: "ai.enabled")
        mode = AIKeyMode(rawValue: defaults.string(forKey: "ai.mode") ?? "") ?? .device
        model = defaults.string(forKey: "ai.model")
        sendsPhotos = defaults.bool(forKey: "ai.photos")
        hasDeviceKey = secrets.load() != nil
    }

    var deviceKey: String? { secrets.load() }

    /// Aturan yang sama dengan server. Kunci berbentuk lain diabaikan server, jadi jangan sampai terkirim.
    nonisolated static func isValidKey(_ key: String) -> Bool {
        key.range(of: "^[A-Za-z0-9._-]{20,256}$", options: .regularExpression) != nil
    }

    func saveDeviceKey(_ key: String) -> Bool {
        guard Self.isValidKey(key), secrets.save(key) else { return false }
        hasDeviceKey = true
        return true
    }

    func deleteDeviceKey() {
        secrets.clear()
        hasDeviceKey = false
    }

    /// Sama dengan web: bila server bisa menyimpan, kunci disimpan terenkripsi di sana, dan kunci yang sudah ada
    /// (diatur dari web atau perangkat lain) langsung dipakai. Kunci perangkat dan pilihan mematikan AI tidak ditimpa.
    func adopt(_ server: AIKeyStatus) {
        guard server.available, !hasDeviceKey else { return }
        if server.stored || defaults.object(forKey: "ai.mode") == nil { mode = .synced }
        if server.stored, defaults.object(forKey: "ai.enabled") == nil { isEnabled = true }
    }

    func reset() {
        deleteDeviceKey()
        isEnabled = false
        mode = .device
        model = nil
        sendsPhotos = false
        // Dianggap belum pernah memilih, agar akun berikutnya mendapat bawaan yang sama.
        ["ai.enabled", "ai.mode", "ai.model", "ai.photos"].forEach(defaults.removeObject)
    }
}
