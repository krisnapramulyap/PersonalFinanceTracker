import XCTest
@testable import SmartFinanceTracker

@MainActor
final class FoundationTests: XCTestCase {
    private let server = URL(string: "https://contoh.test")!

    private func session(_ urlSession: URLSession, store: MemoryStore = MemoryStore()) -> Session {
        Session(store: store, urlSession: urlSession, server: server, ai: .forTests(), offline: .forTests())
    }

    func testPKCEMatchesTheRFCExample() {
        let attempt = WebSignIn(verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", state: "s")
        XCTAssertEqual(attempt.challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
        XCTAssertEqual(WebSignIn.random().count, 43)
        XCTAssertNotEqual(WebSignIn.random(), WebSignIn.random())
        let url = attempt.authorizeURL(server: server, deviceName: "iPhone uji").absoluteString
        XCTAssertTrue(url.hasPrefix("https://contoh.test/oauth/authorize?response_type=code&client_id=smart-finance-ios"))
        XCTAssertTrue(url.contains("code_challenge_method=S256"))
        XCTAssertFalse(url.contains(attempt.verifier))
    }

    func testCallbackIsOnlyAcceptedForThisAttempt() throws {
        let attempt = WebSignIn(verifier: "v", state: "abc")
        func code(_ text: String) throws -> String { try attempt.code(from: URL(string: text)!) }
        XCTAssertEqual(try code("smartfinancetracker://oauth/callback?code=K&state=abc"), "K")
        for bad in ["smartfinancetracker://oauth/callback?code=K&state=lain",
                    "smartfinancetracker://oauth/callback?code=K",
                    "smartfinancetracker://lain/callback?code=K&state=abc",
                    "https://oauth/callback?code=K&state=abc",
                    "smartfinancetracker://oauth/callback?state=abc"] {
            XCTAssertThrowsError(try code(bad), bad) { XCTAssertEqual($0 as? WebSignIn.Failure, .invalidCallback) }
        }
        XCTAssertThrowsError(try code("smartfinancetracker://oauth/callback?error=access_denied&state=abc")) {
            XCTAssertEqual($0 as? WebSignIn.Failure, .denied)
        }
    }

    func testWebCodeBecomesADeviceSession() async throws {
        let store = MemoryStore()
        let signedIn = session(StubProtocol.session { request in
            request.key == "POST /api/v1/oauth/token"
                ? (200, ##"{"access_token":"A","token_type":"Bearer","expires_in":3600,"refresh_token":"R"}"##)
                : (200, ##"{"id":"u1"}"##)
        }, store: store)
        try await signedIn.signIn(code: "K", verifier: "V")
        XCTAssertEqual(store.value, Credentials(accessToken: "A", refreshToken: "R", userId: "u1"))
        let body = try XCTUnwrap(StubProtocol.requests("POST /api/v1/oauth/token").first).body
        XCTAssertEqual(body["grant_type"] as? String, "authorization_code")
        XCTAssertEqual(body["code_verifier"] as? String, "V")
        XCTAssertEqual(body["redirect_uri"] as? String, "smartfinancetracker://oauth/callback")
    }

    func testRejectedCodeKeepsUserSignedOut() async {
        let signedOut = session(StubProtocol.session { _ in (400, ##"{"error":"invalid_grant"}"##) })
        do {
            try await signedOut.signIn(code: "K", verifier: "V")
            XCTFail("harus gagal")
        } catch {
            XCTAssertEqual(error as? WebSignIn.Failure, .rejected)
        }
        XCTAssertFalse(signedOut.isSignedIn)
    }

    func testWebSignInIsOfferedOnlyWhenTheServerHasIt() async {
        let current = await session(StubProtocol.session { _ in (200, ##"{"client_id":"smart-finance-ios"}"##) }).supportsWebSignIn()
        XCTAssertTrue(current)
        // Server versi lama mengalihkan ke halaman masuk.
        let old = await session(StubProtocol.session { _ in (200, "<html>Masuk</html>") }).supportsWebSignIn()
        XCTAssertFalse(old)
    }

    func testOnlyReadsAreRetriedWhenTheConnectionDrops() async {
        for (method, expected) in [("GET", 2), ("POST", 1)] {
            let client = APIClient(baseURL: server, urlSession: StubProtocol.session { _ in (-1, "") })
            _ = try? await client.raw(method, "ref")
            XCTAssertEqual(StubProtocol.requests("\(method) /api/v1/ref").count, expected, method)
        }
    }

    func testHiddenAmountsAreMaskedAndRemembered() {
        XCTAssertEqual(Format.money(1_500_000, hidden: true), "Rp ••••")
        XCTAssertTrue(Format.money(1_500_000, hidden: false).contains("1.500.000"))
        let defaults = testDefaults()
        let privacy = Privacy(defaults: defaults)
        XCTAssertFalse(privacy.hidesAmounts)
        privacy.hidesAmounts = true
        XCTAssertTrue(Privacy(defaults: defaults).hidesAmounts)
    }
}
