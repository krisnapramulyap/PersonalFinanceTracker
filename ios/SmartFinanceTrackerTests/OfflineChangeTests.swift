import XCTest
@testable import SmartFinanceTracker

@MainActor
final class OfflineChangeTests: XCTestCase {
    private let spaces = #"{"active":{"id":"w","name":"U","kind":"personal"},"list":[{"id":"w","name":"U","kind":"personal"}]}"#

    /// Isi server tiruan untuk transaksi t1.
    private struct Server {
        var amount = 25000
        var note = "lama"
        var exists = true
        var isDown = false
    }
    private var server = Server()

    private var row: String {
        #"{"id":"t1","kind":"expense","amount":\#(server.amount),"occurred_at":"2026-12-07T02:30:00.000Z","description":"Kopi","merchant":null,"account_id":"a1","category_id":"c1","note":"\#(server.note)","payment_method":"qris"}"#
    }

    private func original() throws -> Transaction {
        let json = row.replacingOccurrences(of: #""id":"t1","#, with: #""id":"t1","account_name":"BCA","category_name":"Makanan","#)
        return try JSONCoding.decoder.decode(Transaction.self, from: Data(json.utf8))
    }

    private func make(_ offline: OfflineStore = .forTests()) throws -> Session {
        Session(store: MemoryStore(Credentials(accessToken: "t", refreshToken: "r", userId: "u")),
                urlSession: StubProtocol.session { [unowned self] request in
                    if server.isDown { return (0, "") }
                    switch request.key {
                    case "GET /api/v1/workspaces": return (200, spaces)
                    case "GET /api/v1/sync":
                        let change = server.exists ? #"{"op":"upsert","table":"transactions","id":"t1","seq":1,"data":\#(row)}"#
                            : #"{"op":"delete","table":"transactions","id":"t1","seq":2}"#
                        return (200, #"{"changes":[\#(change)],"cursor":2,"has_more":false}"#)
                    case "GET /api/v1/transactions/t1":
                        return server.exists ? (200, #"{"id":"t1","version":"v7","server":{"amount":\#(server.amount),"occurred_at":"2026-12-07T02:30:00.000Z","description":"Kopi"}}"#)
                            : (404, #"{"error":"Transaksi tidak ditemukan."}"#)
                    default: return (200, #"{"ok":true}"#)
                    }
                },
                server: URL(string: "https://uji.test")!, ai: .forTests(), offline: offline, mirror: try XCTUnwrap(SyncStore()))
    }

    private func edited(_ amount: Decimal) throws -> TransactionFields {
        var fields = try XCTUnwrap(original().fields)
        fields.amount = amount
        return fields
    }

    func testQueuedEditSurvivesRestartAndIsSentWithTheCurrentVersion() async throws {
        let offline = OfflineStore.forTests()
        try make(offline).queueChange(original(), update: edited(30000))
        let restarted = try make(offline)
        XCTAssertEqual(restarted.waitingCount, 1)
        await restarted.flush()
        let body = StubProtocol.requests("PATCH /api/v1/transactions/t1")[0].body
        XCTAssertEqual(body["amount"] as? Int, 30000)
        XCTAssertEqual(body["if_version"] as? String, "v7")
        XCTAssertEqual(body["payment_method"] as? String, "qris")
        XCTAssertTrue(restarted.changes.isEmpty)
        XCTAssertTrue(offline.changes(for: "u").isEmpty)
    }

    func testChangeOnAnotherDeviceIsHeldEvenWhenOnlyTheNoteDiffers() async throws {
        let session = try make()
        try session.queueChange(original(), update: edited(30000))
        server.note = "diubah di web"
        await session.flush()
        XCTAssertTrue(StubProtocol.requests("PATCH /api/v1/transactions/t1").isEmpty)
        let conflict = try XCTUnwrap(session.changes.first)
        XCTAssertTrue(conflict.isConflict)
        XCTAssertEqual(conflict.current?.note, "diubah di web")
        XCTAssertEqual(conflict.current?.differences(from: conflict.base), ["catatan"])
        await session.flush()
        XCTAssertTrue(StubProtocol.requests("PATCH /api/v1/transactions/t1").isEmpty, "bentrok tidak dikirim sendiri")
        await session.overwrite(conflict)
        XCTAssertEqual(StubProtocol.requests("PATCH /api/v1/transactions/t1").count, 1)
        XCTAssertTrue(session.changes.isEmpty)
    }

    func testEditThatAlreadyArrivedIsNotSentAgain() async throws {
        let session = try make()
        try session.queueChange(original(), update: edited(30000))
        server.amount = 30000
        await session.flush()
        XCTAssertTrue(StubProtocol.requests("PATCH /api/v1/transactions/t1").isEmpty)
        XCTAssertTrue(session.changes.isEmpty)
    }

    func testDeleteSendsVersionAndAlreadyDeletedCountsAsDone() async throws {
        let session = try make()
        try session.queueChange(original(), update: nil)
        await session.flush()
        XCTAssertEqual(StubProtocol.requests("DELETE /api/v1/transactions/t1")[0].query, "if_version=v7")

        server.exists = false
        let other = try make()
        try other.queueChange(original(), update: nil)
        await other.flush()
        XCTAssertTrue(StubProtocol.requests("DELETE /api/v1/transactions/t1").isEmpty)
        XCTAssertTrue(other.changes.isEmpty)
    }

    func testEditingADeletedTransactionIsAConflictWithoutOverwrite() async throws {
        let session = try make()
        try session.queueChange(original(), update: edited(30000))
        server.exists = false
        await session.flush()
        XCTAssertEqual(session.changes.first?.isConflict, true)
        XCTAssertNil(session.changes.first?.current)
    }

    func testNothingIsSentOrLostWhileStillOfflineAndAccountsStaySeparate() async throws {
        let offline = OfflineStore.forTests()
        let session = try make(offline)
        server.isDown = true
        try session.queueChange(original(), update: nil)
        await session.flush()
        XCTAssertEqual(session.waitingCount, 1)
        XCTAssertTrue(offline.changes(for: "orang-lain").isEmpty)
        session.discard(session.changes[0])
        XCTAssertTrue(offline.changes(for: "u").isEmpty)
    }
}
