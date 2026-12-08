import Foundation
import Observation

@MainActor
@Observable
final class Session {
    nonisolated static let productionServer = URL(string: "https://personal-finance-tracker-henna-kappa.vercel.app")!

    /// Server produksi. Build Debug boleh diarahkan ke server lain lewat argumen peluncuran `-serverAddress`.
    nonisolated static var defaultServer: URL {
        #if DEBUG
        if let override = UserDefaults.standard.volatileDomain(forName: UserDefaults.argumentDomain)["serverAddress"] as? String,
           let url = APIClient.normalizedServer(override) { return url }
        #endif
        return productionServer
    }

    @ObservationIgnored private let store: CredentialStore
    /// Pengaturan dan kunci Gemini milik pengguna yang sedang masuk.
    @ObservationIgnored let ai: AISettings
    @ObservationIgnored private let urlSession: URLSession
    @ObservationIgnored private let server: URL
    /// Hanya satu pembaruan token yang boleh berjalan: memakai refresh token lama mencabut sesi.
    @ObservationIgnored private var refreshTask: Task<Credentials, Error>?

    private(set) var credentials: Credentials?
    /// Dinaikkan setiap kali data berubah agar layar lain memuat ulang.
    private(set) var dataVersion = 0
    /// Dinaikkan saat ruang keuangan diganti agar semua layar dibuat ulang tanpa sisa data ruang lama.
    private(set) var workspaceVersion = 0
    var notice: String?

    init(store: CredentialStore = KeychainStore(),
         urlSession: URLSession = APIClient.defaultSession,
         server: URL = Session.defaultServer,
         ai: AISettings? = nil) {
        self.ai = ai ?? AISettings()
        self.store = store
        self.urlSession = urlSession
        self.server = server
        credentials = store.load()
    }

    var isSignedIn: Bool { credentials != nil }

    func signIn(email: String, password: String, deviceName: String) async throws {
        let response: TokenResponse = try await client(token: nil).send(
            "POST", "auth/token",
            body: LoginRequest(email: email, password: password, deviceName: deviceName))
        notice = nil
        adopt(Credentials(accessToken: response.token, refreshToken: response.refreshToken))
    }

    func signOut() async {
        let _: OKResponse? = try? await call("POST", "auth/logout")
        clear()
        notice = nil
    }

    /// Request terautentikasi dengan jawaban JSON.
    func call<T: Decodable>(_ method: String, _ path: String, query: [String: String] = [:], body: (any Encodable)? = nil) async throws -> T {
        try await authorized { try await $0.send(method, path, query: query, body: body) }
    }

    func raw(_ method: String, _ path: String, query: [String: String] = [:], upload: (data: Data, type: String)? = nil,
             headers: [String: String] = [:]) async throws -> Data {
        try await authorized { try await $0.raw(method, path, query: query, upload: upload, headers: headers) }
    }

    /// Token akses yang kedaluwarsa diperbarui lalu request diulang sekali
    /// (aman: server menolak 401 sebelum mengubah data apa pun).
    private func authorized<T>(_ operation: (APIClient) async throws -> T) async throws -> T {
        guard let used = credentials else {
            throw APIError.unauthorized("Silakan masuk terlebih dahulu.")
        }
        let fresh: Credentials
        do {
            return try await operation(client(token: used.accessToken))
        } catch APIError.unauthorized(let message) {
            fresh = try await renew(replacing: used, message: message)
        }
        do {
            return try await operation(client(token: fresh.accessToken))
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

    private func renew(replacing used: Credentials, message: String) async throws -> Credentials {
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
                let response: RefreshResponse = try await client(token: nil)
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

    private func client(token: String?) -> APIClient {
        APIClient(baseURL: server, token: token, urlSession: urlSession)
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
        // Kunci Gemini milik akun ini tidak boleh terpakai oleh akun berikutnya.
        ai.reset()
        credentials = nil
    }
}
