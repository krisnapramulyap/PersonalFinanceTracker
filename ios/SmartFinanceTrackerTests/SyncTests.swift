import XCTest
@testable import SmartFinanceTracker

@MainActor
final class SyncTests: XCTestCase {
    private let spaces = #"{"active":{"id":"w","name":"U","kind":"personal"},"list":[{"id":"w","name":"U","kind":"personal"}]}"#
    private let firstPage = #"""
    {"changes":[
     {"op":"upsert","table":"accounts","id":"a","seq":1,"data":{"id":"a","name":"BCA"}},
     {"op":"upsert","table":"categories","id":"c","seq":2,"data":{"id":"c","name":"Makanan"}},
     {"op":"upsert","table":"transactions","id":"t1","seq":3,"data":{"id":"t1","kind":"expense","amount":48000.55,"occurred_at":"2026-12-08T06:00:00.123456+00:00","description":"Makan siang","merchant":null,"account_id":"a","category_id":"c"}},
     {"op":"upsert","table":"transactions","id":"t2","seq":4,"data":{"id":"t2","kind":"income","amount":100,"occurred_at":"2026-12-09T06:00:00+00:00","description":"Gaji","merchant":null,"account_id":"a","category_id":null}}],
     "cursor":4,"has_more":false}
    """#

    private func make(_ mirror: SyncStore, offline: OfflineStore = .forTests(),
                      _ handler: @escaping (StubRequest) -> (Int, String)) -> Session {
        let store = MemoryStore(Credentials(accessToken: "t", refreshToken: "r", userId: "u"))
        return Session(store: store, urlSession: StubProtocol.session(handler), server: URL(string: "https://uji.test")!,
                       ai: .forTests(), offline: offline, mirror: mirror)
    }

    func testSyncMirrorsHistoryForOfflineUse() async throws {
        let mirror = try XCTUnwrap(SyncStore())
        let session = make(mirror) { $0.key == "GET /api/v1/workspaces" ? (200, self.spaces) : (200, self.firstPage) }
        await session.sync()
        let all = session.localTransactions(TransactionFilter())
        XCTAssertEqual(all.map(\.id), ["t2", "t1"])
        XCTAssertEqual(all[1].amount, Decimal(string: "48000.55"))
        XCTAssertEqual(all[1].accountName, "BCA")
        XCTAssertEqual(all[1].categoryName, "Makanan")
        XCTAssertEqual(session.localTransactions(TransactionFilter(kind: "expense", search: "siang")).map(\.id), ["t1"])
        XCTAssertTrue(session.localTransactions(TransactionFilter(accountId: "lain")).isEmpty)
        XCTAssertEqual(StubProtocol.requests("GET /api/v1/sync")[0].query.contains("since=0"), true)
        XCTAssertEqual(mirror.state("u|w")?.cursor, 4)
    }

    func testLaterSyncAppliesDeletionAndReloadsOnlyWhenSomethingChanged() async throws {
        var page = firstPage
        let session = make(try XCTUnwrap(SyncStore())) { $0.key == "GET /api/v1/workspaces" ? (200, self.spaces) : (200, page) }
        await session.sync()
        let version = session.dataVersion
        await session.sync()
        XCTAssertEqual(session.dataVersion, version, "baris yang sama tidak memuat ulang layar")
        page = #"{"changes":[{"op":"delete","table":"transactions","id":"t1","seq":5}],"cursor":5,"has_more":false}"#
        await session.sync()
        XCTAssertEqual(session.dataVersion, version + 1)
        XCTAssertEqual(session.localTransactions(TransactionFilter()).map(\.id), ["t2"])
        XCTAssertEqual(session.savedCount, 0, "perubahan dari server tidak memicu haptik simpan")
    }

    func testFailedPageKeepsPreviousCopyAndCursor() async throws {
        let mirror = try XCTUnwrap(SyncStore())
        var fails = false
        let session = make(mirror) {
            if $0.key == "GET /api/v1/workspaces" { return (200, self.spaces) }
            return fails ? (500, #"{"error":"x"}"#) : (200, self.firstPage)
        }
        await session.sync()
        fails = true
        await session.sync()
        XCTAssertEqual(mirror.state("u|w")?.cursor, 4)
        XCTAssertEqual(session.localTransactions(TransactionFilter()).count, 2)
    }

    func testRevokedSpaceIsDroppedAndSignOutClearsEverything() async throws {
        let mirror = try XCTUnwrap(SyncStore())
        try mirror.apply([SyncChange(op: "upsert", table: "accounts", id: "z", data: ["id": .string("z")])],
                         cursor: 1, scope: "u|dicabut", replacing: true)
        let session = make(mirror) {
            if $0.key == "GET /api/v1/workspaces" { return (200, self.spaces) }
            return $0.key == "GET /api/v1/sync" ? (200, self.firstPage) : (200, "{}")
        }
        await session.sync()
        XCTAssertNil(mirror.state("u|dicabut"))
        await session.signOut()
        XCTAssertNil(mirror.state("u|w"))
    }

    func testQueuedEntryWaitsForItsOwnSpace() async throws {
        let offline = OfflineStore.forTests()
        let entry = EntryRequest(clientRef: "ref", kind: "expense", amount: 1, accountId: "a", toAccountId: nil,
                                 categoryId: "c", occurredAt: .now, description: nil)
        offline.save([QueuedEntry(request: entry, createdAt: .now, workspaceId: "lain")], for: "u")
        let session = make(try XCTUnwrap(SyncStore()), offline: offline) {
            $0.key == "GET /api/v1/workspaces" ? (200, self.spaces) : (200, self.firstPage)
        }
        await session.sync()
        await session.flush()
        XCTAssertTrue(StubProtocol.requests("POST /api/v1/entries").isEmpty)
        XCTAssertEqual(session.pending.count, 1)
    }
}
