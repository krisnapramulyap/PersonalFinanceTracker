import XCTest
@testable import SmartFinanceTracker

@MainActor
final class EmailTests: XCTestCase {
    private func decode(_ json: String) throws -> InboxItem {
        try JSONCoding.decoder.decode(InboxItem.self, from: Data(json.utf8))
    }

    func testInboxItemBecomesDraftThatStillNeedsCategory() throws {
        let item = try decode(##"{"id":"i1","status":"pending","received_at":"2026-12-07T08:00:00.000Z","draft":{"kind":"expense","amount":45000,"merchant":"Kopi Uji","description":"Kopi Uji","occurredAt":"2026-12-07T07:05:00.000Z","bank":"BCA","reference":null,"uncertain":false}}"##)
        var draft = item.transactionDraft(accountId: "bca")
        XCTAssertEqual(draft.id, "i1")
        XCTAssertEqual(draft.amount, 45_000)
        XCTAssertNil(draft.request)
        draft.categoryId = "makan"
        let request = try XCTUnwrap(draft.request)
        XCTAssertEqual(request.clientRef, "i1")  // konfirmasi ulang tidak menggandakan
        XCTAssertEqual(request.source, "email")
    }

    func testUncertainDirectionMustBeChecked() throws {
        let item = try decode(##"{"id":"i2","status":"pending","draft":{"kind":"expense","amount":10000,"uncertain":true}}"##)
        XCTAssertEqual(item.transactionDraft(accountId: "a").unresolved, ["kind"])
    }

    func testAccountSuggestionPrefersLastChoiceThenUniqueName() {
        let memory = BankAccountMemory(defaults: testDefaults())
        let accounts = [Account(id: "1", name: "BCA Utama", type: "bank", balance: 0), Account(id: "2", name: "Dompet", type: "cash", balance: 0)]
        XCTAssertEqual(memory.suggestion(for: "BCA", in: accounts), "1")
        XCTAssertNil(memory.suggestion(for: "Mandiri", in: accounts))
        memory.remember("2", for: "BCA")
        XCTAssertEqual(memory.suggestion(for: "BCA", in: accounts), "2")
        XCTAssertEqual(memory.suggestion(for: "BCA", in: [accounts[0]]), "1")  // rekening lama sudah tidak ada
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
