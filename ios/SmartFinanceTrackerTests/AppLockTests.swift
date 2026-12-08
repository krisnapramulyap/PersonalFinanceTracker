import XCTest
@testable import SmartFinanceTracker

@MainActor
final class AppLockTests: XCTestCase {
    private var allows = true
    private var prompts = 0

    private func make(_ defaults: UserDefaults, canAuthenticate: Bool = true) -> AppLock {
        AppLock(defaults: defaults, canAuthenticate: { canAuthenticate },
                authenticate: { _ in self.prompts += 1; return self.allows })
    }

    func testOffByDefault() async {
        let lock = make(testDefaults())
        await lock.sceneChanged(to: .background)
        XCTAssertFalse(lock.showsShield)
        XCTAssertEqual(prompts, 0)
    }

    func testLocksAfterBackgroundAndUnlocks() async {
        let defaults = testDefaults()
        let lock = make(defaults)
        _ = await lock.setEnabled(true)
        await lock.sceneChanged(to: .background)
        XCTAssertTrue(lock.isLocked)
        await lock.sceneChanged(to: .active)
        XCTAssertFalse(lock.showsShield)
        XCTAssertTrue(make(defaults).isLocked, "peluncuran berikutnya terkunci")
    }

    func testCancelledPromptStaysLockedWithoutLooping() async {
        let lock = make(testDefaults())
        _ = await lock.setEnabled(true)
        prompts = 0
        allows = false
        await lock.sceneChanged(to: .background)
        await lock.sceneChanged(to: .active)
        await lock.sceneChanged(to: .inactive)
        await lock.sceneChanged(to: .active)
        XCTAssertTrue(lock.isLocked)
        XCTAssertEqual(prompts, 1)
    }

    func testNeedsAuthenticationToTurnOff() async {
        let lock = make(testDefaults())
        _ = await lock.setEnabled(true)
        allows = false
        _ = await lock.setEnabled(false)
        XCTAssertTrue(lock.isEnabled)
    }

    func testCannotEnableWithoutDevicePasscode() async {
        let lock = make(testDefaults(), canAuthenticate: false)
        let message = await lock.setEnabled(true)
        XCTAssertNotNil(message)
        XCTAssertFalse(lock.isEnabled)
    }
}
