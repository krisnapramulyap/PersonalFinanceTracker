import XCTest
@testable import SmartFinanceTracker

@MainActor
final class SmartInputTests: XCTestCase {
    private let accounts = [
        Account(id: "cash", name: "Uang Tunai", type: "cash", balance: 0),
        Account(id: "bca", name: "BCA", type: "bank", balance: 0),
    ]
    private let categories = [
        Category(id: "makan", name: "Food", kind: "expense", defaultKey: "expense.food"),
        Category(id: "gaji", name: "Gaji", kind: "income"),
    ]
    private var reference: ReferenceData { ReferenceData(accounts: accounts, categories: categories) }
    // Kunci karangan untuk tes.
    private let fakeKey = "kunci-uji-0123456789abcdef"

    private var now: Date {
        Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 2, hour: 15))!
    }

    private func parse(_ text: String) -> [ParsedItem] {
        SmartParser.shared.parse(text, accounts: accounts, categories: categories, now: now)
    }

    private func session(_ ai: AISettings, handler: @escaping (StubRequest) -> (Int, String) = { _ in (200, "{}") }) -> Session {
        Session(store: MemoryStore(Credentials(accessToken: "t", refreshToken: "r")),
                urlSession: StubProtocol.session(handler), server: URL(string: "https://uji.test")!, ai: ai, offline: .forTests())
    }

    func testBundledParserReadsIndonesianSentences() {
        let items = parse("beli nasi goreng 25 ribu pakai bca, terima gaji 7 juta")
        XCTAssertEqual(items.map(\.kind), [.expense, .income])
        XCTAssertEqual(items.map(\.amount), [25_000, 7_000_000])
        XCTAssertEqual(items.first?.accountId, "bca")
        XCTAssertTrue(parse("halo apa kabar").isEmpty)
        XCTAssertEqual(parse("kemarin beli kopi goceng").first.map { Calendar.current.component(.day, from: $0.occurredAt) }, 1)
    }

    func testDraftMapsDefaultCategoryAndBecomesEntryRequest() throws {
        let draft = try XCTUnwrap(TransactionDraft.from(parse("makan siang 45 ribu"), reference: reference).first)
        XCTAssertEqual(draft.categoryId, "makan")  // lewat default_key walau namanya berbahasa Inggris
        XCTAssertEqual(draft.accountId, "cash")
        let request = try XCTUnwrap(draft.request)
        XCTAssertEqual(request.clientRef, draft.id)
        XCTAssertEqual(request.source, "voice")
        XCTAssertNil(request.personName)
    }

    func testAmbiguousDraftCannotBeSavedUntilChecked() throws {
        var draft = try XCTUnwrap(TransactionDraft.from(parse("transfer ke nindya 150.000"), reference: reference).first)
        draft.categoryId = "makan"
        XCTAssertEqual(draft.unresolved, ["kind"])
        XCTAssertNil(draft.request)
        draft.unresolved = []
        XCTAssertNotNil(draft.request)
    }

    func testDebtDraftNeedsPersonAndSendsIt() throws {
        var draft = try XCTUnwrap(TransactionDraft.from(parse("pinjam uang dari Budi 500 ribu"), reference: reference).first)
        XCTAssertEqual(draft.kind, .debtPayable)
        XCTAssertEqual(draft.request?.personName, "Budi")
        XCTAssertNil(draft.request?.categoryId)
        draft.person = " "
        XCTAssertNil(draft.request)
    }

    func testAIAnswerWithoutAmountIsDropped() {
        let data = Data(#"{"items":[{"kind":"expense","amount":0},{"kind":"expense","amount":12000,"accountName":"bca"}]}"#.utf8)
        let items = SmartParser.shared.items(fromAI: data, accounts: accounts, now: now)
        XCTAssertEqual(items.map(\.amount), [12_000])
        XCTAssertEqual(items.first?.accountId, "bca")
    }

    func testReceiptColumnsJoinIntoLinesAndGiveTotal() throws {
        func fragment(_ text: String, _ x: CGFloat, _ y: CGFloat) -> OCRFragment {
            OCRFragment(text: text, box: CGRect(x: x, y: y, width: 0.2, height: 0.03))
        }
        let text = ReceiptOCR.lines(from: [
            fragment("45.000", 0.7, 0.502), fragment("TOKO MAJU", 0.3, 0.9), fragment("TOTAL", 0.1, 0.5),
        ])
        XCTAssertEqual(text, "TOKO MAJU\nTOTAL 45.000")
        let receipt = try XCTUnwrap(SmartParser.shared.receipt(text, now: now))
        XCTAssertEqual(receipt.total, 45_000)
        XCTAssertEqual(TransactionDraft.from(receipt, reference: reference).source, "ocr")
    }

    func testBothGoogleKeyFormatsAreAccepted() {
        XCTAssertTrue(AISettings.isValidKey("AQ.Ab8RN6ExampleExampleExample-Example_0123456789"))
        XCTAssertTrue(AISettings.isValidKey("AIzaSyExampleExampleExample_12345"))
        XCTAssertFalse(AISettings.isValidKey("AQ.Ab8RN6 Example Example Example"))
        XCTAssertFalse(AISettings.isValidKey("pendek"))
    }

    func testAIDoesNothingWithoutUserKey() async {
        let ai = AISettings.forTests()
        let provider = GeminiProvider(session: session(ai))
        for enabled in [false, true] {
            ai.isEnabled = enabled
            do {
                _ = try await provider.ask("halo")
                XCTFail("harus ditolak")
            } catch {}
        }
        XCTAssertTrue(StubProtocol.requests("POST /api/v1/ai/ask").isEmpty)
    }

    func testDeviceKeyTravelsAsHeaderAndNeverInBody() async throws {
        let ai = AISettings.forTests()
        ai.isEnabled = true
        XCTAssertFalse(ai.saveDeviceKey("pendek"))
        XCTAssertTrue(ai.saveDeviceKey(fakeKey))
        let headers = try await GeminiProvider(session: session(ai)).headers()
        XCTAssertEqual(headers["x-ai-key"], fakeKey)
    }

    func testSyncedModeWithoutStoredKeyNeverCallsAI() async {
        let ai = AISettings.forTests()
        ai.isEnabled = true
        ai.mode = .synced
        let provider = GeminiProvider(session: session(ai) { _ in (200, #"{"available":true,"stored":false}"#) })
        do {
            _ = try await provider.ask("halo")
            XCTFail("harus ditolak")
        } catch {}
        XCTAssertTrue(StubProtocol.requests("POST /api/v1/ai/ask").isEmpty)
    }

    func testKeySetOnTheWebIsUsedWithoutAnySetup() {
        let ai = AISettings.forTests()
        ai.adopt(AIKeyStatus(available: true, stored: true))
        XCTAssertEqual(ai.mode, .synced)
        XCTAssertTrue(ai.isEnabled)
    }

    func testServerStorageIsTheDefaultOnlyWhenTheServerCanStore() {
        let ai = AISettings.forTests()
        ai.adopt(AIKeyStatus(available: false, stored: false))
        XCTAssertEqual(ai.mode, .device)
        ai.adopt(AIKeyStatus(available: true, stored: false))
        XCTAssertEqual(ai.mode, .synced)
        XCTAssertFalse(ai.isEnabled)
    }

    func testAdoptKeepsDeviceKeyAndAITurnedOff() {
        let ai = AISettings.forTests()
        XCTAssertTrue(ai.saveDeviceKey(fakeKey))
        ai.adopt(AIKeyStatus(available: true, stored: true))
        XCTAssertEqual(ai.mode, .device)

        ai.deleteDeviceKey()
        ai.isEnabled = false
        ai.adopt(AIKeyStatus(available: true, stored: true))
        XCTAssertFalse(ai.isEnabled)
    }

    func testSignOutRemovesTheUsersKey() async {
        let ai = AISettings.forTests()
        ai.isEnabled = true
        XCTAssertTrue(ai.saveDeviceKey(fakeKey))
        await session(ai).signOut()
        XCTAssertNil(ai.deviceKey)
        XCTAssertFalse(ai.isEnabled)
    }
}
