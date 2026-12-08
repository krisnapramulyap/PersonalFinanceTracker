import XCTest
@testable import SmartFinanceTracker

@MainActor
final class StageCTests: XCTestCase {
    private let categories = [
        Category(id: "c", name: "Kopi", kind: "expense", parentId: "m"),
        Category(id: "m", name: "Makanan", kind: "expense"),
        Category(id: "x", name: "Yatim", kind: "expense", parentId: "hilang"),
    ]

    func testSubcategoriesFollowTheirParent() {
        XCTAssertEqual(categories.arranged.map(\.id), ["m", "c", "x"])
        XCTAssertEqual(categories.label(categories[0]), "Makanan › Kopi")
        XCTAssertEqual(categories.label(categories[2]), "Yatim")
    }

    func testParentIsOmittedUnlessChangedAndNullMeansTopLevel() throws {
        func body(_ parent: String??) throws -> [String: Any] {
            let data = try JSONCoding.encoder.encode(CategoryChange(name: "a", icon: "circle", color: "#000000", parent: parent))
            return try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        }
        XCTAssertNil(try body(nil)["parent_id"])
        XCTAssertTrue(try body(.some(nil))["parent_id"] is NSNull)
        XCTAssertEqual(try body(.some("m"))["parent_id"] as? String, "m")
    }

    func testDuplicateCopiesOrdinaryTransactionsOnly() throws {
        var transaction = Transaction(id: "t", kind: .expense, amount: 48000, occurredAt: .distantPast,
                                      description: "Makan siang", merchant: "Warung", accountName: "BCA", categoryName: "Makanan")
        XCTAssertNil(EntryPreset(duplicating: transaction), "tanpa account_id tidak bisa disalin")
        transaction.accountId = "a"
        transaction.categoryId = "m"
        let preset = try XCTUnwrap(EntryPreset(duplicating: transaction))
        XCTAssertEqual(preset.kind, "expense")
        XCTAssertEqual(preset.amount, 48000)
        XCTAssertEqual([preset.accountId, preset.categoryId, preset.note], ["a", "m", "Makan siang"])
        XCTAssertEqual(preset.merchant, "Warung")
        transaction.billId = "b"
        XCTAssertNil(EntryPreset(duplicating: transaction), "pembayaran tagihan tidak disalin")
    }

    func testAdjustmentHistoryDecodes() throws {
        let list = try JSONCoding.decoder.decode(AccountAdjustmentList.self, from: Data(
            #"{"adjustments":[{"id":"1","old_initial":100,"new_initial":75.5,"diff":-24.5,"created_at":"2026-12-08T06:00:00.000Z"}]}"#.utf8))
        XCTAssertEqual(list.adjustments[0].diff, Decimal(string: "-24.5"))
    }
}
