import Foundation
import Observation

@MainActor
@Observable
final class Session {
    private static let serverKey = "serverAddress"

    private(set) var token: String? = Keychain.read()
    private(set) var serverAddress = UserDefaults.standard.string(forKey: Session.serverKey) ?? ""
    /// Dinaikkan setiap kali data berubah agar layar lain memuat ulang.
    private(set) var dataVersion = 0
    /// Dinaikkan saat ruang keuangan diganti agar semua layar dibuat ulang tanpa sisa data ruang lama.
    private(set) var workspaceVersion = 0
    var notice: String?

    var isSignedIn: Bool { token != nil && APIClient.normalizedServer(serverAddress) != nil }

    func signIn(server: String, email: String, password: String) async throws {
        guard let url = APIClient.normalizedServer(server) else {
            throw APIError.network("Alamat server tidak valid. Gunakan alamat https.")
        }
        struct Credentials: Encodable { let email: String; let password: String }
        let response: TokenResponse = try await APIClient(baseURL: url)
            .send("POST", "auth/token", body: Credentials(email: email, password: password))
        Keychain.save(response.token)
        UserDefaults.standard.set(url.absoluteString, forKey: Self.serverKey)
        serverAddress = url.absoluteString
        notice = nil
        token = response.token
    }

    func signOut() async {
        let _: OKResponse? = try? await call("POST", "auth/logout")
        clear()
    }

    /// Request terautentikasi. Respons 401 menghapus token dan kembali ke layar masuk.
    func call<T: Decodable>(_ method: String, _ path: String, query: [String: String] = [:], body: (any Encodable)? = nil) async throws -> T {
        guard let url = APIClient.normalizedServer(serverAddress), let token else {
            throw APIError.unauthorized("Silakan masuk terlebih dahulu.")
        }
        do {
            return try await APIClient(baseURL: url, token: token).send(method, path, query: query, body: body)
        } catch let error as APIError {
            if case .unauthorized(let message) = error, self.token == token {
                clear()
                notice = message
            }
            throw error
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

    private func clear() {
        Keychain.delete()
        token = nil
    }
}
