import XCTest
@testable import SmartFinanceTracker

@MainActor
final class PocketTests: XCTestCase {
    private let daily = Pocket(id: "p1", accountId: "a1", name: "Harian", balance: 2_000_000)

    private func session() -> Session {
        Session(store: MemoryStore(Credentials(accessToken: "t", refreshToken: "r")),
                urlSession: StubProtocol.session { _ in (200, "{}") }, server: URL(string: "https://uji.test")!, ai: .forTests(), offline: .forTests())
    }

    func testDirectNeedsPocketWithEnoughBalance() {
        var draft = AllocationDraft(method: "direct")
        XCTAssertNotNil(draft.problem(amount: 150_000, unallocated: 0, pockets: [daily]))
        draft.pocketId = "p1"
        XCTAssertNil(draft.problem(amount: 150_000, unallocated: 0, pockets: [daily]))
        XCTAssertNotNil(draft.problem(amount: 3_000_000, unallocated: 0, pockets: [daily]))
    }

    func testUnallocatedNeedsFundsOrExplicitOverdraw() {
        var draft = AllocationDraft(method: "unallocated")
        XCTAssertNil(draft.problem(amount: 500_000, unallocated: 2_000_000, pockets: [daily]))
        XCTAssertNotNil(draft.problem(amount: 500_000, unallocated: 100_000, pockets: [daily]))
        draft.overdraw = true
        XCTAssertNil(draft.problem(amount: 500_000, unallocated: 100_000, pockets: [daily]))
    }

    func testManualNeverBlocksTheRealTransaction() {
        XCTAssertNil(AllocationDraft().problem(amount: 9_000_000, unallocated: -1, pockets: [daily]))
    }

    func testPartialReservationLeavesUncoveredObligation() {
        let funding = CardFunding(balance: -1_000_000, reserved: 300_000)
        XCTAssertEqual(funding.outstanding, 1_000_000)
        XCTAssertEqual(funding.uncovered, 700_000)
        XCTAssertEqual(CardFunding(balance: 50_000, reserved: 0).outstanding, 0)
    }

    func testNextCardDateUsesLastDayOfShortMonth() {
        func date(_ text: String) -> Date { JSONCoding.parseDate("\(text)T05:00:00Z")! }
        func next(_ day: Int, _ from: String) -> String { Format.isoDay(CardCycle.nextDate(day: day, from: date(from))!) }
        XCTAssertEqual(next(31, "2027-02-10"), "2027-02-28")
        XCTAssertEqual(next(10, "2026-12-10"), "2026-12-10")
        XCTAssertEqual(next(5, "2026-12-10"), "2027-01-05")
    }

    func testEntryCarriesAllocationReservationAndCardPayment() async throws {
        var entry = EntryRequest(clientRef: "r1", kind: "expense", amount: 1_000_000, accountId: "cc", toAccountId: nil,
                                 categoryId: "c1", occurredAt: .now, description: nil)
        entry.reserve = [ReserveLine(sourceAccountId: "a1", sourcePocketId: "p1", amount: 300_000)]
        entry.useReservationIds = ["v1"]
        let _: OKResponse = try await session().call("POST", "entries", body: entry)
        let body = StubProtocol.requests("POST /api/v1/entries")[0].body
        let line = (body["reserve"] as? [[String: Any]])?.first
        XCTAssertEqual(line?["source_pocket_id"] as? String, "p1")
        XCTAssertEqual(line?["amount"] as? Int, 300_000)
        XCTAssertEqual(body["use_reservation_ids"] as? [String], ["v1"])
        XCTAssertNil(body["alloc_method"])
    }

    func testClearingPocketTargetSendsNull() async throws {
        let _: OKResponse = try await session().call("PATCH", "pockets/p1", body: PocketChange(name: "A", targetAmount: nil))
        let body = StubProtocol.requests("PATCH /api/v1/pockets/p1")[0].body
        XCTAssertTrue(body["target_amount"] is NSNull)
    }

    func testCardUpdateKeepsOtherFields() async throws {
        var card = CardInfo(creditLimit: 1, annualFee: 500, status: "blocked", note: "catatan")
        card.creditLimit = 10_000_000
        let _: OKResponse = try await session().call("PUT", "accounts/cc/card", body: card)
        let body = StubProtocol.requests("PUT /api/v1/accounts/cc/card")[0].body
        XCTAssertEqual(body["annual_fee"] as? Int, 500)
        XCTAssertEqual(body["status"] as? String, "blocked")
        XCTAssertEqual(body["note"] as? String, "catatan")
    }

    func testReferenceDataDecodesPocketsAndAllocation() throws {
        let json = ##"{"accounts":[{"id":"a1","name":"BCA","type":"bank","balance":10000000,"pockets_total":2000000,"reserved_total":0,"unallocated":8000000,"overallocated":0,"default_alloc_method":"direct"}],"categories":[],"pockets":[{"id":"p1","account_id":"a1","name":"Harian","icon":"wallet","color":"#059669","target_amount":null,"balance":2000000}]}"##
        let data = try JSONCoding.decoder.decode(ReferenceData.self, from: Data(json.utf8))
        XCTAssertEqual(data.pockets?.first?.accountId, "a1")
        XCTAssertEqual(data.accounts.first?.defaultAllocMethod, "direct")
    }
}
