import XCTest
@testable import SmartFinanceTracker

final class GoogleSignInTests: XCTestCase {
    private let google = GoogleSignIn(clientId: "123-uji.apps.googleusercontent.com",
                                      verifier: String(repeating: "v", count: 43), state: "s1", nonce: "n1")

    func testAuthorizeURLGoesStraightToGoogle() throws {
        let url = google.authorizeURL
        XCTAssertEqual(url.host, "accounts.google.com")
        let items = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        let values = Dictionary(items.map { ($0.name, $0.value ?? "") }) { first, _ in first }
        XCTAssertEqual(values["redirect_uri"], "com.googleusercontent.apps.123-uji:/oauth2redirect")
        XCTAssertEqual(values["nonce"], "n1")
        XCTAssertEqual(values["code_challenge_method"], "S256")
        XCTAssertNil(values["client_secret"])
    }

    func testCallbackIsCheckedBeforeUsingTheCode() throws {
        let good = URL(string: "com.googleusercontent.apps.123-uji:/oauth2redirect?code=abc&state=s1")!
        XCTAssertEqual(try google.code(from: good), "abc")
        XCTAssertThrowsError(try google.code(from: URL(string: "com.googleusercontent.apps.123-uji:/oauth2redirect?code=abc&state=lain")!))
        XCTAssertThrowsError(try google.code(from: URL(string: "skema.lain:/oauth2redirect?code=abc&state=s1")!))
        XCTAssertThrowsError(try google.code(from: URL(string: "com.googleusercontent.apps.123-uji:/oauth2redirect?error=access_denied&state=s1")!))
    }

    func testProvidersWithoutIosClientHideTheButton() throws {
        let old = try JSONCoding.decoder.decode(AuthProviders.self, from: Data(#"{"google":true}"#.utf8))
        XCTAssertNil(old.googleIosClientId)
        let new = try JSONCoding.decoder.decode(AuthProviders.self, from: Data(#"{"google":true,"google_ios_client_id":"x"}"#.utf8))
        XCTAssertEqual(new.googleIosClientId, "x")
    }
}
