import Foundation
import Security

struct Credentials: Codable, Equatable {
    let accessToken: String
    let refreshToken: String?
    /// Memisahkan antrean offline per akun. Sesi lama belum menyimpannya.
    var userId: String? = nil
}

protocol CredentialStore {
    func load() -> Credentials?
    func save(_ credentials: Credentials)
    func clear()
}

/// Kedua token disimpan sebagai satu item agar tidak pernah terpisah saat dirotasi.
struct KeychainStore: CredentialStore {
    private var base: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword,
         kSecAttrService: "SmartFinanceTracker",
         kSecAttrAccount: "session-token"]
    }

    func load() -> Credentials? {
        var query = base
        query[kSecReturnData] = true
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        if let credentials = try? JSONDecoder().decode(Credentials.self, from: data) { return credentials }
        // Format lama: hanya token akses sebagai teks.
        return String(data: data, encoding: .utf8).map { Credentials(accessToken: $0, refreshToken: nil) }
    }

    func save(_ credentials: Credentials) {
        guard let data = try? JSONEncoder().encode(credentials) else { return }
        let update = [kSecValueData: data] as CFDictionary
        if SecItemUpdate(base as CFDictionary, update) == errSecItemNotFound {
            var query = base
            query[kSecValueData] = data
            query[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(query as CFDictionary, nil)
        }
    }

    func clear() {
        SecItemDelete(base as CFDictionary)
    }
}
