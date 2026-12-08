import XCTest
@testable import SmartFinanceTracker

@MainActor
final class SpaceTests: XCTestCase {
    private func make(_ handler: @escaping (StubRequest) -> (Int, String)) -> Session {
        Session(store: MemoryStore(Credentials(accessToken: "t", refreshToken: "r")), urlSession: StubProtocol.session(handler),
                server: URL(string: "https://uji.test")!, ai: .forTests(), offline: .forTests())
    }

    func testWorkspaceStateWithInvitationsAndMembersDecode() throws {
        let state = try JSONCoding.decoder.decode(WorkspaceState.self, from: Data(#"""
        {"active":{"id":"me","name":"U","kind":"personal","role":"owner","permissions":{},"ownerName":"U","legacy":false},
         "list":[],"invitations":[{"workspaceId":"w","workspaceName":"Rumah","kind":"shared","ownerName":"A","permissions":{}}]}
        """#.utf8))
        XCTAssertTrue(state.active.isOwner)
        XCTAssertEqual(state.invitations?.first?.id, "w")
        let list = try JSONCoding.decoder.decode(MemberList.self, from: Data(
            #"{"members":[{"memberId":"m","name":"B","email":null,"role":"member","status":"pending","permissions":{"budgets":"view"},"isMe":false}]}"#.utf8))
        XCTAssertEqual(list.members[0].permissions["budgets"], "view")
        XCTAssertNil(list.members[0].email)
    }

    func testMemberChangeKeepsServerKeyNames() async throws {
        let session = make { _ in (200, "{}") }
        let change = MemberChange(memberId: "m", permissions: ["transactions": "view"])
        let _: OKResponse = try await session.call("PATCH", "workspaces/w/members", body: change.body)
        let body = StubProtocol.requests("PATCH /api/v1/workspaces/w/members")[0].body
        XCTAssertEqual(body["memberId"] as? String, "m")
        XCTAssertEqual((body["permissions"] as? [String: String])?["transactions"], "view")
    }

    func testRemovingActiveSpaceReloadsEverything() async throws {
        let session = make { _ in (200, #"{"ok":true}"#) }
        let before = session.workspaceVersion
        try await session.removeWorkspace("w", method: "DELETE", path: "", body: ["confirm": "Rumah"], wasActive: true)
        XCTAssertEqual(session.workspaceVersion, before + 1)
        XCTAssertEqual(StubProtocol.requests("DELETE /api/v1/workspaces/w")[0].body["confirm"] as? String, "Rumah")
    }

    func testFailedRemovalChangesNothing() async {
        let session = make { _ in (400, #"{"error":"Nama ruang yang diketik tidak sama."}"#) }
        let before = (session.workspaceVersion, session.dataVersion)
        try? await session.removeWorkspace("w", method: "DELETE", path: "", body: ["confirm": "x"], wasActive: true)
        XCTAssertEqual(session.workspaceVersion, before.0)
        XCTAssertEqual(session.dataVersion, before.1)
    }
}
