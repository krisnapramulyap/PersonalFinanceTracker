import XCTest
@testable import SmartFinanceTracker

final class LanguageTests: XCTestCase {
    private func defaults() -> (UserDefaults, String) {
        let name = "uji-bahasa-\(UUID().uuidString)"
        addTeardownBlock { UserDefaults.standard.removePersistentDomain(forName: name) }
        return (UserDefaults(suiteName: name)!, name)
    }

    func testIndonesianIsTheDefaultAndAChoiceIsKept() {
        let (store, name) = defaults()
        AppLanguage.applyDefault(in: store, domain: name)
        XCTAssertEqual(AppLanguage.selected(in: store, domain: name), .indonesian)
        AppLanguage.select(.english, in: store)
        AppLanguage.applyDefault(in: store, domain: name)
        XCTAssertEqual(AppLanguage.selected(in: store, domain: name), .english)
    }

    /// Setiap teks harus punya terjemahan dengan penanda nilai yang sama, agar tidak ada angka tertukar.
    func testEnglishBundleKeepsEveryPlaceholder() throws {
        let path = try XCTUnwrap(Bundle.main.path(forResource: "en", ofType: "lproj"))
        let table = try XCTUnwrap(NSDictionary(contentsOfFile: path + "/Localizable.strings") as? [String: String])
        XCTAssertGreaterThan(table.count, 600)
        let marker = try NSRegularExpression(pattern: "%(\\d+\\$)?(@|lld)")
        func markers(_ text: String) -> [String] {
            marker.matches(in: text, range: NSRange(text.startIndex..., in: text))
                .map { String(text[Range($0.range(at: 2), in: text)!]) }.sorted()
        }
        for (key, value) in table {
            XCTAssertEqual(markers(key), markers(value), key)
        }
    }
}
