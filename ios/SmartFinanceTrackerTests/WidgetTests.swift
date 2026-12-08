import XCTest
@testable import SmartFinanceTracker

final class WidgetTests: XCTestCase {
    private let suite = "uji.widget.\(UUID().uuidString)"
    private var store: WidgetStore!
    private let sample = WidgetSnapshot(balance: "Rp100", expense: "Rp10", space: "Pribadi", updatedAt: Date())

    override func setUp() { store = WidgetStore(defaults: UserDefaults(suiteName: suite)!, reload: {}) }
    override func tearDown() { UserDefaults.standard.removePersistentDomain(forName: suite) }

    func testFiguresAreStoredOnlyWhenAllowed() {
        store.publish(sample, allowed: false)
        XCTAssertNil(store.snapshot)
        store.publish(sample, allowed: true)
        XCTAssertEqual(store.snapshot, sample)
        store.publish(sample, allowed: false)
        XCTAssertNil(store.snapshot)
    }

    func testLastMonthIsNotCalledThisMonth() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Jakarta")!
        let november = calendar.date(from: DateComponents(year: 2026, month: 11, day: 30, hour: 23))!
        let december = calendar.date(from: DateComponents(year: 2026, month: 12, day: 1))!
        let old = WidgetSnapshot(balance: "", expense: "", space: "", updatedAt: november)
        XCTAssertTrue(old.isCurrentPeriod(now: november, calendar: calendar))
        XCTAssertFalse(old.isCurrentPeriod(now: december, calendar: calendar))
    }

    @MainActor
    func testSignOutRemovesFigures() async {
        store.publish(sample, allowed: true)
        let session = Session(store: MemoryStore(), ai: .forTests(), offline: .forTests(), widget: store)
        await session.signOut()
        XCTAssertNil(store.snapshot)
    }

    func testHidingBalancesRemovesFiguresAtOnce() {
        store.publish(sample, allowed: true)
        let privacy = Privacy(defaults: UserDefaults(suiteName: suite)!)
        privacy.onHide = { self.store.clear() }
        privacy.hidesAmounts = true
        XCTAssertNil(store.snapshot)
    }
}
