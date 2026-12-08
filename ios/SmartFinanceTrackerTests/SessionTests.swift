import XCTest
@testable import SmartFinanceTracker

@MainActor
final class SessionTests: XCTestCase {
    private let old = Credentials(accessToken: "lama", refreshToken: "r1")
    private let rotated = #"{"token":"baru","refresh_token":"r2"}"#
    private let expired = (401, #"{"error":"Silakan masuk terlebih dahulu."}"#)

    private func make(_ store: MemoryStore, _ handler: @escaping (StubRequest) -> (Int, String)) -> Session {
        Session(store: store, urlSession: StubProtocol.session(handler), server: URL(string: "https://uji.test")!, ai: .forTests(), offline: .forTests())
    }

    /// Token "lama" selalu ditolak, token "baru" diterima.
    private func rotatingServer(_ request: StubRequest) -> (Int, String) {
        if request.key == "POST /api/v1/auth/refresh" { return (200, rotated) }
        return request.authorization == "Bearer baru" ? (200, "{}") : expired
    }

    func testProductionServerIsHttpsAndUsedByDefault() {
        XCTAssertEqual(APIClient.normalizedServer(Session.productionServer.absoluteString), Session.productionServer)
        XCTAssertEqual(Session.defaultServer, Session.productionServer)
    }

    func testSignInStoresBothTokensAndSendsDeviceName() async throws {
        let store = MemoryStore()
        let session = make(store) { _ in (200, #"{"token":"t","refresh_token":"r","user":{"id":"u","email":"a@b.c","name":"U"}}"#) }
        try await session.signIn(email: "a@b.c", password: "x", deviceName: "iPhone Uji")
        XCTAssertEqual(store.value, Credentials(accessToken: "t", refreshToken: "r", userId: "u"))
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/auth/token")[0].body["device_name"] as? String, "iPhone Uji")
    }

    func testExpiredAccessTokenIsRefreshedAndRequestRetried() async throws {
        let store = MemoryStore(old)
        let session = make(store, rotatingServer)
        let _: OKResponse = try await session.call("GET", "ref")
        XCTAssertEqual(store.value, Credentials(accessToken: "baru", refreshToken: "r2"))
        XCTAssertEqual(StubProtocol.requests("GET /api/v1/ref").count, 2)
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/auth/refresh")[0].body["refresh_token"] as? String, "r1")
    }

    func testConcurrentRequestsRefreshOnlyOnce() async throws {
        let session = make(MemoryStore(old), rotatingServer)
        try await withThrowingTaskGroup(of: Void.self) { group in
            for _ in 0..<6 {
                group.addTask { let _: OKResponse = try await session.call("GET", "ref") }
            }
            try await group.waitForAll()
        }
        XCTAssertEqual(StubProtocol.requests("POST /api/v1/auth/refresh").count, 1)
    }

    func testRejectedRefreshSignsOut() async {
        let store = MemoryStore(old)
        let session = make(store) { request in
            request.key == "POST /api/v1/auth/refresh" ? (401, #"{"error":"Sesi dicabut.","code":"refresh_reuse"}"#) : self.expired
        }
        let result: OKResponse? = try? await session.call("GET", "ref")
        XCTAssertNil(result)
        XCTAssertNil(store.value)
        XCTAssertFalse(session.isSignedIn)
        XCTAssertEqual(session.notice, "Sesi dicabut.")
    }

    func testServerFailureDuringRefreshKeepsSession() async {
        let store = MemoryStore(old)
        let session = make(store) { request in
            request.key == "POST /api/v1/auth/refresh" ? (503, #"{"error":"Sibuk."}"#) : self.expired
        }
        let result: OKResponse? = try? await session.call("GET", "ref")
        XCTAssertNil(result)
        XCTAssertEqual(store.value, old)
    }

    func testOldTokenWithoutRefreshSignsOut() async {
        let store = MemoryStore(Credentials(accessToken: "lama", refreshToken: nil))
        let session = make(store) { _ in self.expired }
        let result: OKResponse? = try? await session.call("GET", "ref")
        XCTAssertNil(result)
        XCTAssertNil(store.value)
        XCTAssertTrue(StubProtocol.requests("POST /api/v1/auth/refresh").isEmpty)
    }
}
