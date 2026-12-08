import XCTest
@testable import SmartFinanceTracker

final class ShareTests: XCTestCase {
    private var inbox: SharedInbox!

    override func setUp() {
        inbox = SharedInbox(folder: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
    }

    override func tearDown() { inbox.clear() }

    func testItemsAreReadOldestFirstAndRemoved() throws {
        let photo = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try Data([1, 2, 3]).write(to: photo)
        try inbox.add(text: "  beli kopi 30 ribu  ")
        Thread.sleep(forTimeInterval: 0.01)
        try inbox.add(imageAt: photo)

        let first = try XCTUnwrap(inbox.next)
        XCTAssertEqual(try String(contentsOf: first.url, encoding: .utf8), "beli kopi 30 ribu")
        inbox.remove(first)
        let second = try XCTUnwrap(inbox.next)
        guard case .image(let url) = second else { return XCTFail("harus gambar") }
        XCTAssertEqual(try Data(contentsOf: url), Data([1, 2, 3]))
        inbox.remove(second)
        XCTAssertNil(inbox.next)
    }

    func testEmptyAndOversizedContentIsRefused() throws {
        XCTAssertThrowsError(try inbox.add(text: " \n "))
        let big = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try Data(count: SharedInbox.maxImageBytes + 1).write(to: big)
        defer { try? FileManager.default.removeItem(at: big) }
        XCTAssertThrowsError(try inbox.add(imageAt: big))
        XCTAssertNil(inbox.next)
    }

    @MainActor
    func testSignOutDiscardsUncheckedShares() async throws {
        try inbox.add(text: "rahasia akun lama")
        let session = Session(store: MemoryStore(), ai: .forTests(), offline: .forTests(), inbox: inbox)
        await session.signOut()
        XCTAssertNil(inbox.next)
    }

    func testAppGroupAndExtensionAreConfigured() throws {
        XCTAssertNotNil(SharedInbox.shared)
        let plugins = try XCTUnwrap(Bundle.main.builtInPlugInsURL)
        XCTAssertTrue(FileManager.default.fileExists(atPath: plugins.appendingPathComponent("SmartFinanceShare.appex").path))
    }
}
