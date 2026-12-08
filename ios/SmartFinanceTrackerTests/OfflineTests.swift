import XCTest
@testable import SmartFinanceTracker

@MainActor
final class OfflineTests: XCTestCase {
    private let signedIn = Credentials(accessToken: "t", refreshToken: "r", userId: "u1")

    private func make(_ offline: OfflineStore, user: Credentials? = nil,
                      _ handler: @escaping (StubRequest) -> (Int, String)) -> Session {
        Session(store: MemoryStore(user ?? signedIn), urlSession: StubProtocol.session(handler),
                server: URL(string: "https://uji.test")!, ai: .forTests(), offline: offline)
    }

    /// Status 0 membuat stub gagal seperti tidak ada jaringan.
    private let down: (Int, String) = (0, "")

    private func entry(_ ref: String) -> EntryRequest {
        EntryRequest(clientRef: ref, kind: "expense", amount: 15_000, accountId: "a1", toAccountId: nil,
                     categoryId: "c1", occurredAt: Date(timeIntervalSince1970: 1_800_000_000), description: "Parkir")
    }

    func testEntryWithoutConnectionIsQueuedAndSurvivesRestart() async throws {
        let offline = OfflineStore.forTests()
        let queued = try await make(offline) { _ in self.down }.submit(entry("ref-1"))
        XCTAssertTrue(queued)
        let restarted = make(offline) { _ in (200, "{}") }
        XCTAssertEqual(restarted.pending.map(\.id), ["ref-1"])
        await restarted.flush()
        XCTAssertTrue(restarted.pending.isEmpty)
        XCTAssertTrue(offline.queue(for: "u1").isEmpty)
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/entries")[0].body["client_ref"] as? String, "ref-1")
    }

    func testRejectedEntryStaysWithReasonAndOthersStillGo() async throws {
        let offline = OfflineStore.forTests()
        let first = make(offline) { _ in self.down }
        _ = try await first.submit(entry("ditolak"))
        _ = try await first.submit(entry("diterima"))
        let online = make(offline) { request in
            request.body["client_ref"] as? String == "ditolak" ? (400, #"{"error":"Saldo Pocket tidak cukup."}"#) : (200, "{}")
        }
        await online.flush()
        XCTAssertEqual(online.pending.map(\.id), ["ditolak"])
        XCTAssertEqual(online.pending[0].error, "Saldo Pocket tidak cukup.")
    }

    func testFlushStopsWhenStillOffline() async throws {
        let offline = OfflineStore.forTests()
        let session = make(offline) { _ in self.down }
        _ = try await session.submit(entry("a"))
        _ = try await session.submit(entry("b"))
        let before = StubProtocol.requests("POST /api/v1/entries").count
        await session.flush()
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/entries").count, before + 1)
        XCTAssertEqual(session.pending.count, 2)
    }

    func testRefusalFromServerIsNotQueued() async {
        let session = make(.forTests()) { _ in (400, #"{"error":"Nominal tidak valid."}"#) }
        do {
            _ = try await session.submit(entry("x"))
            XCTFail("seharusnya ditolak")
        } catch {}
        XCTAssertTrue(session.pending.isEmpty)
    }

    func testQueueBelongsToOneAccount() async throws {
        let offline = OfflineStore.forTests()
        _ = try await make(offline) { _ in self.down }.submit(entry("milik-u1"))
        let other = make(offline, user: Credentials(accessToken: "t", refreshToken: "r", userId: "u2")) { _ in (200, "{}") }
        XCTAssertTrue(other.pending.isEmpty)
        await other.flush()
        XCTAssertTrue(StubProtocol.requests("POST /api/v1/entries").isEmpty)
    }

    func testCachedReferenceIsShownOfflineAndRemovedOnSignOut() async throws {
        let offline = OfflineStore.forTests()
        let reference = #"{"accounts":[{"id":"a1","name":"BCA","type":"bank","balance":10}],"categories":[]}"#
        let _: ReferenceData = try await make(offline) { _ in (200, reference) }.call("GET", "ref")
        let session = make(offline) { _ in self.down }
        let cached: ReferenceData = try await session.call("GET", "ref")
        XCTAssertEqual(cached.accounts.map(\.name), ["BCA"])
        XCTAssertTrue(session.isOffline)
        await session.signOut()
        XCTAssertNil(offline.cached(key: "ref"))
    }

    func testSearchesAndOtherEndpointsAreNotCached() {
        XCTAssertNotNil(OfflineStore.cacheKey("transactions", query: ["limit": "50"]))
        XCTAssertNil(OfflineStore.cacheKey("transactions", query: ["q": "kopi"]))
        XCTAssertNil(OfflineStore.cacheKey("ai/key", query: [:]))
        XCTAssertNil(OfflineStore.cacheKey("auth/sessions", query: [:]))
    }

    func testRemindersFireDayBeforeAndOnTheDayWithoutRevealingNames() throws {
        let now = try XCTUnwrap(Format.date(isoDay: "2026-12-08"))  // 12.00 WIB
        let dues = [DueReminders.Due(id: "b1", kind: "Tagihan", name: "Listrik", day: "2026-12-10"),
                    DueReminders.Due(id: "b2", kind: "Tagihan", name: "Air", day: "2026-12-08")]
        let hidden = DueReminders.plan(dues, now: now, showsDetails: false)
        XCTAssertEqual(hidden.map(\.id), ["due.b1.1", "due.b1.0"])  // 09.00 hari ini sudah lewat
        XCTAssertEqual(hidden.map(\.fire.day), [9, 10])
        XCTAssertFalse(hidden.contains { $0.body.contains("Listrik") })
        XCTAssertEqual(DueReminders.plan(dues, now: now, showsDetails: true)[0].body, "Tagihan Listrik jatuh tempo besok.")
    }

    func testCardDueDayRollsToNextMonthAndShortMonths() throws {
        let now = try XCTUnwrap(Format.date(isoDay: "2027-01-31"))
        XCTAssertEqual(DueReminders.nextCardDue(day: 31, now: now), "2027-01-31")
        XCTAssertEqual(DueReminders.nextCardDue(day: 30, now: now), "2027-02-28")
        XCTAssertEqual(DueReminders.nextCardDue(day: 5, now: now), "2027-02-05")
    }
}
