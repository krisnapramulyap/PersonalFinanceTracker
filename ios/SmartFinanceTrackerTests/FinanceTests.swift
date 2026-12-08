import XCTest
@testable import SmartFinanceTracker

@MainActor
final class FinanceTests: XCTestCase {
    private func session(_ handler: @escaping (StubRequest) -> (Int, String)) -> Session {
        Session(store: MemoryStore(Credentials(accessToken: "t", refreshToken: "r")),
                urlSession: StubProtocol.session(handler), server: URL(string: "https://uji.test")!, ai: .forTests(), offline: .forTests())
    }

    private func account(_ balance: Decimal) -> Account {
        Account(id: "a1", name: "BCA", type: "bank", balance: balance)
    }

    func testMoneyText() {
        XCTAssertEqual(MoneyText.clean("Rp 1.500.000"), "1500000")
        XCTAssertEqual(MoneyText.clean("12,345"), "12,34")
        XCTAssertEqual(MoneyText.parse("1500,25"), Decimal(string: "1500.25"))
        XCTAssertNil(MoneyText.parse(""))
        XCTAssertEqual(MoneyText.string(Decimal(string: "1500.25")!), "1500,25")
    }

    func testAdjustmentMatchesWebRule() {
        let plan = BalanceAdjustment(balance: 900, initialBalance: 1000, actual: 950)
        XCTAssertEqual(plan.difference, 50)
        XCTAssertEqual(plan.newInitialBalance, 1050)
    }

    func testAdjustBalancePatchesInitialBalanceOnly() async throws {
        let session = session { request in
            request.key == "GET /api/v1/accounts/a1"
                ? (200, #"{"account":{"id":"a1","name":"BCA","type":"bank","balance":900,"initial_balance":1000}}"#)
                : (200, #"{"ok":true}"#)
        }
        let saved = try await session.adjustBalance(of: account(900), to: 950)
        XCTAssertTrue(saved)
        let body = StubProtocol.requests("PATCH /api/v1/accounts/a1")[0].body
        XCTAssertEqual(body.keys.sorted(), ["initial_balance"])
        XCTAssertEqual((body["initial_balance"] as? NSNumber)?.decimalValue, 1050)
    }

    func testAdjustBalanceRefusesStaleBalance() async throws {
        let session = session { _ in (200, #"{"account":{"id":"a1","name":"BCA","type":"bank","balance":800,"initial_balance":1000}}"#) }
        let saved = try await session.adjustBalance(of: account(900), to: 950)
        XCTAssertFalse(saved)
        XCTAssertTrue(StubProtocol.requests("PATCH /api/v1/accounts/a1").isEmpty)
    }

    private func row(_ extra: String = "") throws -> Transaction {
        let json = #"{"id":"t1","kind":"expense","amount":25000,"occurred_at":"2026-12-07T02:30:00.000Z","description":"Kopi","merchant":null,"account_name":"BCA","category_name":"Makanan","account_id":"a1","category_id":"c1"\#(extra)}"#
        return try JSONCoding.decoder.decode(Transaction.self, from: Data(json.utf8))
    }

    func testVersionIsRejectedWhenServerDiffers() async throws {
        var amount = 25000
        let session = session { _ in
            (200, #"{"id":"t1","version":"v1","server":{"amount":\#(amount),"occurred_at":"2026-12-07T02:30:00.000Z","description":"Kopi"}}"#)
        }
        let same = try await session.version(of: row())
        XCTAssertEqual(same, "v1")
        amount = 30000
        let changed = try await session.version(of: row())
        XCTAssertNil(changed)
    }

    func testDeleteSendsVersion() async throws {
        let session = session { _ in (200, #"{"ok":true}"#) }
        try await session.delete(row(), ifVersion: "v1")
        XCTAssertEqual(StubProtocol.requests("DELETE /api/v1/transactions/t1")[0].query, "if_version=v1")
    }

    func testEditKeepsPaymentMethodAndNote() async throws {
        let original = try row(#","note":"catatan","payment_method":"qris""#)
        XCTAssertTrue(original.isEditable)
        let session = session { _ in (200, #"{"ok":true}"#) }
        let _: OKResponse = try await session.call("PATCH", "transactions/t1", body: TransactionUpdate(
            accountId: "a1", categoryId: "c1", amount: 1, occurredAt: original.occurredAt, description: "Kopi",
            note: original.note, paymentMethod: original.paymentMethod, ifVersion: "v1"))
        let body = StubProtocol.requests("PATCH /api/v1/transactions/t1")[0].body
        XCTAssertEqual(body["payment_method"] as? String, "qris")
        XCTAssertEqual(body["note"] as? String, "catatan")
        XCTAssertEqual(body["if_version"] as? String, "v1")
    }

    func testBillAndRefundRowsAreNotEditable() throws {
        XCTAssertFalse(try row(#","bill_id":"b1""#).isEditable)
        let refund = try JSONCoding.decoder.decode(Transaction.self, from: Data(#"{"id":"t2","kind":"income","amount":1,"occurred_at":"2026-12-07T02:30:00Z","description":"Refund: Kopi","merchant":null,"account_name":"BCA","category_name":null,"account_id":"a1","category_id":null}"#.utf8))
        XCTAssertTrue(refund.isRefund)
        XCTAssertFalse(refund.isEditable)
    }

    func testTransferFeeAndAttachmentUpload() async throws {
        let session = session { _ in (200, #"{"ok":true}"#) }
        let _: OKResponse = try await session.call("POST", "entries", body: EntryRequest(
            clientRef: "r1", kind: "transfer", amount: 100, accountId: "a1", toAccountId: "a2",
            categoryId: nil, occurredAt: .now, description: nil, fee: 2500))
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/entries")[0].body["fee"] as? Int, 2500)
        try await session.attach(Data([1, 2, 3]), toClientRef: "r1", isTransfer: true)
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/attachments")[0].query, "kind=transfer&name=struk.jpg&ref=r1")
    }

    func testPhotoIsShrunkBelowUploadLimit() {
        let big = UIGraphicsImageRenderer(size: CGSize(width: 3000, height: 2000)).pngData { context in
            UIColor.systemGreen.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 3000, height: 2000))
        }
        let jpeg = ImageCompression.jpeg(from: big)
        XCTAssertNotNil(jpeg)
        XCTAssertLessThanOrEqual(max(UIImage(data: jpeg!)!.size.width, UIImage(data: jpeg!)!.size.height), 1600)
        XCTAssertNil(ImageCompression.jpeg(from: Data([0, 1])))
    }

    func testNetWorthBreakdownDecodes() throws {
        let value = try JSONCoding.decoder.decode(NetWorth.self, from: Data(#"{"net_worth":5,"assets":{"accounts":10,"investments":0,"receivables":0,"total":10},"liabilities":{"credit_cards":5,"borrowed":0,"total":5}}"#.utf8))
        XCTAssertEqual(value.liabilities?.creditCards, 5)
    }
}
