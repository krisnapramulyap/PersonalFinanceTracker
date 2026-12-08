import XCTest
@testable import SmartFinanceTracker

@MainActor
final class PeriodTests: XCTestCase {
    private let payday = PeriodPrefs(periodMode: "payday", paydayDay: 25)

    private func days(_ range: (start: Date, end: Date)?) -> [String] {
        range.map { [Format.isoDay($0.start), Format.isoDay($0.end)] } ?? []
    }

    func testPaydayPeriodFollowsTheWebRules() {
        let now = Format.date(isoDay: "2026-12-08")!
        XCTAssertEqual(days(payday.range(now: now)), ["2026-11-25", "2026-12-25"])
        XCTAssertEqual(days(payday.range(now: now, back: 1)), ["2026-10-25", "2026-11-25"])
        // Gajian 31 di bulan pendek memakai hari terakhir.
        let late = PeriodPrefs(periodMode: "payday", paydayDay: 31)
        XCTAssertEqual(days(late.range(now: Format.date(isoDay: "2027-03-05")!)), ["2027-02-28", "2027-03-31"])
        XCTAssertEqual(PeriodPrefs.text(payday.range(now: now)!), "\(Format.day(isoDay: "2026-11-25")) – \(Format.day(isoDay: "2026-12-24"))")
    }

    func testCurrentBudgetMonthIsWhereThePeriodStarted() {
        let now = Format.date(isoDay: "2026-12-08")!
        XCTAssertEqual(Format.month(payday.currentMonth(now: now)), "2026-11")
        XCTAssertEqual(Format.month(PeriodPrefs().currentMonth(now: now)), "2026-12")
        XCTAssertNil(PeriodPrefs().range(now: now))
    }

    func testReportOnlyShiftsTheMonthChoices() {
        let now = Format.date(isoDay: "2026-12-08")!
        XCTAssertEqual(days(ReportPeriod.thisMonth.range(now: now, prefs: payday)), ["2026-11-25", "2026-12-25"])
        XCTAssertEqual(days(ReportPeriod.lastMonth.range(now: now, prefs: payday)), ["2026-10-25", "2026-11-25"])
        XCTAssertEqual(days(ReportPeriod.thisYear.range(now: now, prefs: payday)), ["2026-01-01", "2027-01-01"])
        XCTAssertEqual(days(ReportPeriod.thisMonth.range(now: now, prefs: PeriodPrefs())), ["2026-12-01", "2027-01-01"])
    }

    func testBudgetAnswerCarriesRolloverAndDailyAllowance() throws {
        let json = #"{"period":{"mode":"payday","start":"2026-11-25","end":"2026-12-24","days":30,"rollover":true},"daily":{"perDay":10000.5,"remaining":1,"days":17},"total_budget":120,"total_spent":50,"budgets":[{"id":"b","category_id":"c","name":"M","amount":100,"carry":20,"limit":120,"spent":50}]}"#
        let progress = try JSONCoding.decoder.decode(BudgetProgress.self, from: Data(json.utf8))
        XCTAssertEqual(progress.budgets[0].ceiling, 120)
        XCTAssertEqual(progress.daily?.perDay, Decimal(string: "10000.5"))
        XCTAssertEqual(progress.period?.start, "2026-11-25")
    }

    func testSettingsAreSentWithServerNames() throws {
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONCoding.encoder.encode(
            PeriodPrefs(periodMode: "payday", paydayDay: 25, budgetRollover: true))) as? [String: Any])
        XCTAssertEqual(object["period_mode"] as? String, "payday")
        XCTAssertEqual(object["payday_day"] as? Int, 25)
        XCTAssertEqual(object["budget_rollover"] as? Bool, true)
    }

    func testWidgetFigureExpiresWithThePayPeriod() {
        let end = Format.date(isoDay: "2026-12-25")!
        let snapshot = WidgetSnapshot(balance: "a", expense: "b", space: "c",
                                      updatedAt: Format.date(isoDay: "2026-11-30")!, periodEnd: end)
        // Ganti bulan kalender tidak membuang angka; akhir periode membuangnya.
        XCTAssertTrue(snapshot.isCurrentPeriod(now: Format.date(isoDay: "2026-12-08")!))
        XCTAssertFalse(snapshot.isCurrentPeriod(now: end))
    }
}
