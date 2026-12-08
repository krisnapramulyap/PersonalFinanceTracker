import CryptoKit
import Foundation

/// Login lewat halaman web (OAuth 2.0 Authorization Code + PKCE). Kata sandi dan Google tidak pernah lewat aplikasi.
struct WebSignIn {
    static let clientId = "smart-finance-ios"
    static let callbackScheme = "smartfinancetracker"
    static let redirectURI = "smartfinancetracker://oauth/callback"

    enum Failure: LocalizedError, Equatable {
        case denied, invalidCallback, rejected

        var errorDescription: String? {
            switch self {
            case .denied: String(localized: "Izin masuk tidak diberikan.")
            case .invalidCallback: String(localized: "Jawaban login web tidak sah. Coba lagi.")
            case .rejected: String(localized: "Server menolak login ini. Coba lagi.")
            }
        }
    }

    struct Metadata: Decodable {
        let clientId: String
    }

    struct Exchange: Encodable {
        var grantType = "authorization_code"
        var clientId = WebSignIn.clientId
        let code: String
        let codeVerifier: String
        var redirectUri = WebSignIn.redirectURI
    }

    struct Tokens: Decodable {
        let accessToken: String
        let refreshToken: String
    }

    let verifier: String
    let state: String

    init(verifier: String = WebSignIn.random(), state: String = WebSignIn.random()) {
        self.verifier = verifier
        self.state = state
    }

    var challenge: String {
        Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
    }

    func authorizeURL(server: URL, deviceName: String) -> URL {
        var components = URLComponents(url: server.appending(path: "oauth/authorize"), resolvingAgainstBaseURL: false)!
        components.queryItems = [
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "client_id", value: Self.clientId),
            URLQueryItem(name: "redirect_uri", value: Self.redirectURI),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "label", value: deviceName),
        ]
        return components.url!
    }

    /// Kode dari alamat balik; ditolak bila alamat atau `state` tidak persis milik permintaan ini.
    func code(from callback: URL) throws -> String {
        guard let components = URLComponents(url: callback, resolvingAgainstBaseURL: false),
              components.scheme == Self.callbackScheme, components.host == "oauth", components.path == "/callback"
        else { throw Failure.invalidCallback }
        let values = Dictionary((components.queryItems ?? []).map { ($0.name, $0.value ?? "") }) { first, _ in first }
        guard values["state"] == state else { throw Failure.invalidCallback }
        if values["error"] != nil { throw Failure.denied }
        guard let code = values["code"], !code.isEmpty else { throw Failure.invalidCallback }
        return code
    }

    /// 32 byte acak dari sistem → 43 karakter base64url.
    static func random() -> String {
        var generator = SystemRandomNumberGenerator()
        return base64URL(Data((0..<32).map { _ in UInt8.random(in: .min ... .max, using: &generator) }))
    }

    static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
