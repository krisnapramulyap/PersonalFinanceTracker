import XCTest
@testable import SmartFinanceTracker

@MainActor
final class EmailTests: XCTestCase {
    private func decode(_ json: String) throws -> EmailImport {
        try JSONCoding.decoder.decode(EmailImport.self, from: Data(json.utf8))
    }

    func testImportBecomesDraftThatStillNeedsCategoryAndAccount() throws {
        let item = try decode(##"{"id":"i1","status":"needs_review","bank":"BCA","kind":"expense","amount":45000,"occurred_at":"2026-12-07T07:05:00.000Z","merchant":"Kopi Uji","last4":"1234","account_id":null}"##)
        var draft = item.draft()
        XCTAssertEqual(draft.id, "i1")
        XCTAssertEqual(draft.amount, 45_000)
        XCTAssertNil(draft.accountId)
        XCTAssertNil(draft.request)
        draft.accountId = "bca"
        draft.categoryId = "makan"
        let request = try XCTUnwrap(draft.request)
        XCTAssertEqual(request.clientRef, "i1")  // konfirmasi ulang tidak menggandakan
        XCTAssertEqual(request.source, "import")
    }

    func testUnknownKindAndAmountMustBeFilledByUser() throws {
        let item = try decode(##"{"id":"i2","status":"failed","bank":"BRI","kind":null,"amount":null,"account_id":"a"}"##)
        let draft = item.draft()
        XCTAssertEqual(draft.unresolved, ["kind"])
        XCTAssertEqual(draft.amountText, "")
        XCTAssertEqual(item.warning, "Nominal tidak terbaca")
        XCTAssertNotNil(draft.problem)
    }

    func testCallbackAcceptsOnlyOurGmailRedirect() {
        let values = EmailCallback.values(from: URL(string: "sftracker://gmail?code=abc&state=x.y")!)
        XCTAssertEqual(values?.code, "abc")
        XCTAssertEqual(values?.state, "x.y")
        XCTAssertNil(EmailCallback.values(from: URL(string: "sftracker://lain?code=abc&state=x")!))
        XCTAssertNil(EmailCallback.values(from: URL(string: "https://gmail?code=abc&state=x")!))
        XCTAssertNil(EmailCallback.values(from: URL(string: "sftracker://gmail?error=access_denied")!))
    }
}
