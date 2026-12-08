import XCTest
@testable import SmartFinanceTracker

final class DeepLinkTests: XCTestCase {
    private func action(_ string: String) -> AppAction? { AppAction(url: URL(string: string)!) }

    func testKnownLinksOpenTheirScreen() {
        XCTAssertEqual(action("smartfinancetracker://open/expense"), .expense)
        XCTAssertEqual(action("smartfinancetracker://open/income"), .income)
        XCTAssertEqual(action("smartfinancetracker://open/sentence"), .sentence)
        XCTAssertEqual(action("smartfinancetracker://open/receipt"), .receipt)
        XCTAssertEqual(action("smartfinancetracker://open/dashboard"), .dashboard)
    }

    func testOtherLinksAreIgnored() {
        XCTAssertNil(action("smartfinancetracker://oauth/callback?code=x&state=y"))
        XCTAssertNil(action("smartfinancetracker://open/delete"))
        XCTAssertNil(action("smartfinancetracker://open"))
        XCTAssertNil(action("smartfinancetracker://open/expense/extra"))
        XCTAssertNil(action("https://open/expense"))
    }

    func testSchemeIsRegisteredAndWidgetIsEmbedded() throws {
        let types = try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]])
        XCTAssertEqual(types.first?["CFBundleURLSchemes"] as? [String], [WebSignIn.callbackScheme])
        let plugins = try XCTUnwrap(Bundle.main.builtInPlugInsURL)
        XCTAssertTrue(FileManager.default.fileExists(atPath: plugins.appendingPathComponent("SmartFinanceWidget.appex").path))
    }
}
