import XCTest
@testable import SmartFinanceTracker

final class APIClientTests: XCTestCase {
    private let tx = #"{"id":"t1","kind":"expense","amount":25000,"occurred_at":"2026-12-07T02:30:00.123456+00:00","description":null,"merchant":null,"account_name":"BCA","category_name":"Makanan"}"#

    private func client(_ body: String, status: Int = 200) -> APIClient {
        APIClient(baseURL: URL(string: "https://uji.test")!, token: "tkn",
                  urlSession: StubProtocol.session { _ in (status, body) })
    }

    func testServerAddress() {
        XCTAssertEqual(APIClient.normalizedServer("app.vercel.app/")?.absoluteString, "https://app.vercel.app")
        XCTAssertEqual(APIClient.normalizedServer("https://app.vercel.app/login?next=%2F#x")?.absoluteString, "https://app.vercel.app")
        XCTAssertEqual(APIClient.normalizedServer("http://localhost:3000/dashboard")?.absoluteString, "http://localhost:3000")
        XCTAssertNil(APIClient.normalizedServer("http://example.com"))
        XCTAssertNotNil(APIClient.normalizedServer("http://127.0.0.1:3000"))
    }

    func testPlusIsEncodedAndPathIsVersioned() throws {
        let url = try client("{}").request("GET", "dashboard", query: ["start": "2026-12-01T00:00:00+07:00"]).url!
        XCTAssertEqual(url.path, "/api/v1/dashboard")
        XCTAssertTrue(url.absoluteString.contains("%2B07:00"))
    }

    func testMoneyIsDecimalAndLiquidBalanceSkipsCardAndInvestment() async throws {
        let accounts = [("bank", "1500000.25"), ("cash", "100"), ("credit", "-500"), ("investment", "900")]
            .enumerated().map { #"{"id":"a\#($0.offset)","name":"A","type":"\#($0.element.0)","balance":\#($0.element.1)}"# }
        let ref: ReferenceData = try await client(#"{"accounts":[\#(accounts.joined(separator: ","))],"categories":[]}"#)
            .send("GET", "ref")
        XCTAssertEqual(ref.accounts[0].balance, Decimal(string: "1500000.25"))
        XCTAssertEqual(ref.accounts.liquidBalance, Decimal(string: "1500100.25"))
    }

    func testDecodesResponses() async throws {
        let dashboard: Dashboard = try await client(#"{"total_balance":100,"income":0,"expense":25000,"by_category":[{"id":null,"name":"Tanpa Kategori","total":25000}],"recent":[\#(tx)]}"#)
            .send("GET", "dashboard")
        XCTAssertEqual(dashboard.recent[0].accountName, "BCA")
        let worth: NetWorth = try await client(#"{"net_worth":-5}"#).send("GET", "net-worth")
        XCTAssertEqual(worth.netWorth, -5)
        let budgets: BudgetProgress = try await client(#"{"total_budget":1,"total_spent":0,"budgets":[{"id":"b1","category_id":"c1","name":"M","amount":1,"spent":0}]}"#)
            .send("GET", "budgets")
        XCTAssertEqual(budgets.budgets[0].categoryId, "c1")
        let spaces: WorkspaceState = try await client(#"{"active":{"id":"w1","name":"Uji","kind":"personal"},"list":[{"id":"w2","name":"Keluarga","kind":"shared"}]}"#)
            .send("GET", "workspaces")
        XCTAssertEqual(spaces.active.title, "Pribadi")
        XCTAssertEqual(spaces.list[0].title, "Keluarga")
        let devices: DeviceSessionList = try await client(#"{"sessions":[{"id":"s1","kind":"web","label":null,"user_agent":"x","created_at":"2026-12-07T00:00:00.000Z","last_used_at":"2026-12-07T00:00:00.000Z","expires_at":"2026-12-08T00:00:00.000Z","current":false}]}"#)
            .send("GET", "auth/sessions")
        XCTAssertEqual(devices.sessions[0].title, "Peramban web")
    }

    func testEntryFieldNames() async throws {
        let _: OKResponse = try await client(#"{"ok":true}"#).send("POST", "entries", body: EntryRequest(
            clientRef: "r1", kind: "expense", amount: 25000, accountId: "a1", toAccountId: nil,
            categoryId: "c1", occurredAt: Date(timeIntervalSince1970: 0), description: nil))
        let body = StubProtocol.requests("POST /api/v1/entries")[0].body
        XCTAssertEqual(body["client_ref"] as? String, "r1")
        XCTAssertEqual(body["account_id"] as? String, "a1")
        XCTAssertEqual(body["category_id"] as? String, "c1")
        XCTAssertEqual(body["occurred_at"] as? String, "1970-01-01T00:00:00Z")
    }

    func testServerErrorMessageIsShown() async {
        do {
            let _: OKResponse = try await client(#"{"error":"Pilih kategori."}"#, status: 400).send("GET", "x")
            XCTFail("harus gagal")
        } catch let error as APIError {
            XCTAssertEqual(error.errorDescription, "Pilih kategori.")
            XCTAssertFalse(error.outcomeUnknown)
        } catch { XCTFail("\(error)") }
    }
}
