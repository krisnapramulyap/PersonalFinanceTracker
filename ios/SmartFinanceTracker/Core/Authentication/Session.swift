import Foundation
import Observation

@MainActor
@Observable
final class Session {
    private static let serverKey = "serverAddress"

    @ObservationIgnored private let store: CredentialStore
    @ObservationIgnored private let urlSession: URLSession
    @ObservationIgnored private let defaults: UserDefaults
    /// Hanya satu pembaruan token yang boleh berjalan: memakai refresh token lama mencabut sesi.
    @ObservationIgnored private var refreshTask: Task<Credentials, Error>?

    private(set) var credentials: Credentials?
    private(set) var serverAddress: String
    /// Dinaikkan setiap kali data berubah agar layar lain memuat ulang.
    private(set) var dataVersion = 0
    /// Dinaikkan saat ruang keuangan diganti agar semua layar dibuat ulang tanpa sisa data ruang lama.
    private(set) var workspaceVersion = 0
    var notice: String?

    init(store: CredentialStore = KeychainStore(),
         urlSession: URLSession = APIClient.defaultSession,
         defaults: UserDefaults = .standard) {
        self.store = store
        self.urlSession = urlSession
        self.defaults = defaults
        credentials = store.load()
        serverAddress = defaults.string(forKey: Self.serverKey) ?? ""
    }

    var isSignedIn: Bool { credentials != nil && APIClient.normalizedServer(serverAddress) != nil }

    func signIn(server: String, email: String, password: String, deviceName: String) async throws {
        guard let url = APIClient.normalizedServer(server) else {
            throw APIError.network("Alamat server tidak valid. Gunakan alamat https.")
        }
        let response: TokenResponse = try await client(url, token: nil).send(
            "POST", "auth/token",
            body: LoginRequest(email: email, password: password, deviceName: deviceName))
        defaults.set(url.absoluteString, forKey: Self.serverKey)
        serverAddress = url.absoluteString
        notice = nil
        adopt(Credentials(accessToken: response.token, refreshToken: response.refreshToken))
    }

    func signOut() async {
        let _: OKResponse? = try? await call("POST", "auth/logout")
        clear()
        notice = nil
    }

    /// Request terautentikasi. Token akses yang kedaluwarsa diperbarui lalu request diulang sekali
    /// (aman: server menolak 401 sebelum mengubah data apa pun).
    func call<T: Decodable>(_ method: String, _ path: String, query: [String: String] = [:], body: (any Encodable)? = nil) async throws -> T {
        guard let url = APIClient.normalizedServer(serverAddress), let used = credentials else {
            throw APIError.unauthorized("Silakan masuk terlebih dahulu.")
        }
        let fresh: Credentials
        do {
            return try await client(url, token: used.accessToken).send(method, path, query: query, body: body)
        } catch APIError.unauthorized(let message) {
            fresh = try await renew(replacing: used, at: url, message: message)
        }
        do {
            return try await client(url, token: fresh.accessToken).send(method, path, query: query, body: body)
        } catch APIError.unauthorized(let message) {
            end(ifStill: fresh, message: message)
            throw APIError.unauthorized(message)
        }
    }

    func switchWorkspace(to id: String) async throws {
        struct Target: Encodable { let id: String }
        let _: OKResponse = try await call("POST", "workspaces/switch", body: Target(id: id))
        workspaceVersion += 1
    }

    func dataChanged() {
        dataVersion += 1
    }

    private func renew(replacing used: Credentials, at url: URL, message: String) async throws -> Credentials {
        guard let current = credentials else { throw APIError.unauthorized(message) }
        // Request lain sudah lebih dulu memperbarui token.
        if current != used { return current }
        if let refreshTask { return try await refreshTask.value }
        guard let refreshToken = current.refreshToken else {
            end(ifStill: current, message: message)
            throw APIError.unauthorized(message)
        }
        // Task terpisah: pembatalan layar pemanggil tidak boleh memutus rotasi di tengah jalan.
        let task = Task { () throws -> Credentials in
            defer { refreshTask = nil }
            do {
                let response: RefreshResponse = try await client(url, token: nil)
                    .send("POST", "auth/refresh", body: RefreshRequest(refreshToken: refreshToken))
                guard credentials == current else { throw APIError.unauthorized(message) }
                let next = Credentials(accessToken: response.token, refreshToken: response.refreshToken)
                adopt(next)
                return next
            } catch APIError.unauthorized(let reason) {
                end(ifStill: current, message: reason)
                throw APIError.unauthorized(reason)
            }
        }
        refreshTask = task
        return try await task.value
    }

    private func client(_ url: URL, token: String?) -> APIClient {
        APIClient(baseURL: url, token: token, urlSession: urlSession)
    }

    private func adopt(_ next: Credentials) {
        store.save(next)
        credentials = next
    }

    private func end(ifStill expected: Credentials, message: String) {
        guard credentials == expected else { return }
        clear()
        notice = message
    }

    private func clear() {
        store.clear()
        credentials = nil
    }
}
