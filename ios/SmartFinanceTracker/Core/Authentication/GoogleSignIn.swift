import Foundation

/// Masuk dengan Google langsung ke Google (OAuth + PKCE), tanpa halaman web aplikasi.
/// Aplikasi hanya memegang kode sekali pakai; server yang menukarnya menjadi sesi.
struct GoogleSignIn {
    let clientId: String
    let verifier: String
    let state: String
    let nonce: String

    init(clientId: String, verifier: String = WebSignIn.random(), state: String = WebSignIn.random(),
         nonce: String = WebSignIn.random()) {
        self.clientId = clientId
        self.verifier = verifier
        self.state = state
        self.nonce = nonce
    }

    /// Skema balik klien iOS Google: client ID yang dibalik.
    var callbackScheme: String { clientId.split(separator: ".").reversed().joined(separator: ".") }
    var redirectURI: String { "\(callbackScheme):/oauth2redirect" }

    var authorizeURL: URL {
        var components = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        components.queryItems = [
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "redirect_uri", value: redirectURI),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "nonce", value: nonce),
            URLQueryItem(name: "code_challenge", value: WebSignIn(verifier: verifier).challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "prompt", value: "select_account"),
        ]
        return components.url!
    }

    func code(from callback: URL) throws -> String {
        guard let components = URLComponents(url: callback, resolvingAgainstBaseURL: false),
              components.scheme?.lowercased() == callbackScheme.lowercased(), components.path == "/oauth2redirect"
        else { throw WebSignIn.Failure.invalidCallback }
        let values = Dictionary((components.queryItems ?? []).map { ($0.name, $0.value ?? "") }) { first, _ in first }
        guard values["state"] == state else { throw WebSignIn.Failure.invalidCallback }
        if values["error"] != nil { throw WebSignIn.Failure.denied }
        guard let code = values["code"], !code.isEmpty else { throw WebSignIn.Failure.invalidCallback }
        return code
    }

    struct Exchange: Encodable {
        let code: String
        let codeVerifier: String
        let nonce: String
        let deviceName: String
    }

    struct Tokens: Decodable {
        let token: String
        let refreshToken: String
    }
}

/// Cara masuk yang ditawarkan server. Server lama tidak menyebut client ID iOS.
struct AuthProviders: Decodable {
    var googleIosClientId: String?
}
