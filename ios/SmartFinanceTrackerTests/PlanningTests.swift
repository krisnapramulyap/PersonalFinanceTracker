import XCTest
@testable import SmartFinanceTracker

@MainActor
final class PlanningTests: XCTestCase {
    private func session() -> Session {
        Session(store: MemoryStore(Credentials(accessToken: "t", refreshToken: "r")),
                urlSession: StubProtocol.session { _ in (200, "{}") }, server: URL(string: "https://uji.test")!, ai: .forTests(), offline: .forTests())
    }

    private func input(_ kind: RecurringKind, date: String?) -> RecurringInput {
        RecurringInput(kind: kind, name: "Listrik", amount: 250_000, date: date, repeats: "monthly",
                       accountId: nil, categoryId: nil, totalInstallments: nil, autoRecord: false)
    }

    func testEditingBillWithoutDateChangeKeepsServerAnchorDay() async throws {
        let _: OKResponse = try await session().call("PATCH", "bills/b1", body: input(.bill, date: nil))
        let body = StubProtocol.requests("PATCH /api/v1/bills/b1")[0].body
        XCTAssertNil(body["next_due_date"])
        XCTAssertTrue(body["account_id"] is NSNull)
        XCTAssertTrue(body["total_installments"] is NSNull)
        XCTAssertNil(body["auto_record"])
    }

    func testSubscriptionUsesItsOwnFieldNames() async throws {
        let _: OKResponse = try await session().call("POST", "subscriptions", body: input(.subscription, date: "2027-01-31"))
        let body = StubProtocol.requests("POST /api/v1/subscriptions")[0].body
        XCTAssertEqual(body["next_payment_date"] as? String, "2027-01-31")
        XCTAssertEqual(body["period"] as? String, "monthly")
        XCTAssertEqual(body["auto_record"] as? Bool, false)
        XCTAssertNil(body["frequency"])
    }

    func testReportRangesFollowJakartaCalendar() {
        let now = JSONCoding.parseDate("2026-12-31T18:00:00Z")!  // 1 Januari 2027 di WIB
        func text(_ period: ReportPeriod) -> [String] {
            let range = period.range(now: now)
            return [Format.isoDay(range.start), Format.isoDay(range.end)]
        }
        XCTAssertEqual(text(.thisMonth), ["2027-01-01", "2027-02-01"])
        XCTAssertEqual(text(.lastMonth), ["2026-12-01", "2027-01-01"])
        XCTAssertEqual(text(.threeMonths), ["2026-11-01", "2027-02-01"])
        XCTAssertEqual(text(.thisYear), ["2027-01-01", "2028-01-01"])
    }

    func testDateOnlyRoundTrip() {
        XCTAssertEqual(Format.isoDay(Format.date(isoDay: "2027-02-28")!), "2027-02-28")
        XCTAssertNil(Format.date(isoDay: "salah"))
    }

    func testPlanningResponsesDecode() throws {
        func decode<T: Decodable>(_ json: String) throws -> T {
            try JSONCoding.decoder.decode(T.self, from: Data(json.utf8))
        }
        let debts: DebtList = try decode(#"{"rows":[{"id":"d","direction":"payable","person_name":"Andi","amount":100,"paid_amount":40,"remaining_amount":60,"account_id":null,"due_date":"2027-01-05","description":null,"status":"partial"}]}"#)
        XCTAssertEqual(debts.rows[0].remainingAmount, 60)
        let bill: RecurringDetail = try decode(#"{"bill":{"id":"b","name":"KPR","bill_type":"mortgage","amount":5,"next_due_date":"2027-01-31","frequency":"monthly","is_active":true,"total_installments":12,"paid_installments":2},"payments":[]}"#)
        XCTAssertEqual(bill.bill?.nextDate, "2027-01-31")
        let goals: SavingsList = try decode(#"{"rows":[{"id":"g","name":"Haji","target_amount":100,"target_date":null,"account_name":null,"is_archived":false,"saved_amount":25,"progress_pct":25}]}"#)
        XCTAssertEqual(goals.rows[0].savedAmount, 25)
        let report: Report = try decode(#"{"totals":{"income":10,"expense":4,"net":6,"savings_rate":60,"tx_count":2,"avg_daily_expense":0.13},"expense_by_category":[{"name":"Makan","total":4,"pct":100}],"income_by_category":[],"by_account":[{"id":"a","name":"BCA","income":10,"expense":4,"transfer_in":0,"transfer_out":0,"balance":6}],"top_expenses":[{"id":"t","occurred_at":"2026-12-01T00:00:00.000Z","description":"Kopi","category_name":null,"account_name":"BCA","amount":4}]}"#)
        XCTAssertEqual(report.totals.net, 6)
    }

    func testPaymentsCarryClientRef() async throws {
        let _: OKResponse = try await session().call("POST", "bills/b1/pay", body: RecurringPay(
            accountId: "a1", amount: 1, paidAt: .now, clientRef: "ref-1"))
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/bills/b1/pay")[0].body["client_ref"] as? String, "ref-1")
    }
}
