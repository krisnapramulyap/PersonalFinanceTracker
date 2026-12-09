import XCTest
import UserNotifications
@testable import SmartFinanceTracker

@MainActor
final class CaptureTests: XCTestCase {
    func testOnlyRupiahNotificationsWithoutCodesLeaveThePhone() {
        XCTAssertTrue(NotificationCapture.shouldSend("Pembayaran QRIS Rp45.000 ke WARUNG UJI berhasil."))
        XCTAssertTrue(NotificationCapture.shouldSend("Transfer IDR 1,000,000 berhasil. Jangan berikan PIN/OTP ke siapa pun."))
        XCTAssertFalse(NotificationCapture.shouldSend("Kode OTP Anda adalah 123456 untuk transaksi Rp45.000"))
        XCTAssertFalse(NotificationCapture.shouldSend("OTP: 998877. Transaksi Rp10.000"))
        XCTAssertFalse(NotificationCapture.shouldSend("Promo akhir tahun sudah tiba, cek aplikasi Anda"))
    }

    func testInstallButtonsPointAtTwoDifferentICloudShortcuts() {
        let links = [NotificationCapture.shortcutURL, NotificationCapture.screenshotShortcutURL]
        for link in links {
            XCTAssertEqual(link.host(), "www.icloud.com")
            XCTAssertEqual(link.pathComponents.dropLast().last, "shortcuts")
        }
        XCTAssertEqual(Set(links).count, 2)
    }

    func testUncategorizedReminderFiresAtSevenAndNeverWithoutAny() throws {
        let morning = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-09T01:00:00Z")) // 08.00 WIB
        XCTAssertNil(DueReminders.uncategorizedPlan(count: 0, now: morning))
        let today = try XCTUnwrap(DueReminders.uncategorizedPlan(count: 3, now: morning))
        XCTAssertEqual(today.fire.day, 9)
        XCTAssertEqual(today.fire.hour, 19)
        XCTAssertFalse(today.body.contains("Rp"))
        let night = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-09T14:00:00Z")) // 21.00 WIB
        XCTAssertEqual(try XCTUnwrap(DueReminders.uncategorizedPlan(count: 3, now: night)).fire.day, 10)
        XCTAssertFalse(DueReminders.uncategorizedId.hasPrefix("due."))
    }

    func testDailyReminderRepeatsAtEightAndCarriesNoAmount() throws {
        let request = DueReminders.dailyRequest()
        let trigger = try XCTUnwrap(request.trigger as? UNCalendarNotificationTrigger)
        XCTAssertTrue(trigger.repeats)
        XCTAssertEqual(trigger.dateComponents.hour, 20)
        XCTAssertFalse(request.content.body.contains("Rp"))
        XCTAssertFalse(request.identifier.hasPrefix("due."))
    }

    private let reference = ReferenceData(
        accounts: [Account(id: "bca", name: "BCA", type: "bank", balance: 0)],
        categories: [Category(id: "makan", name: "Makan", kind: "expense"), Category(id: "gaji", name: "Gaji", kind: "income")])

    private func item(_ suggestion: String) throws -> InboxItem {
        try JSONCoding.decoder.decode(InboxItem.self, from: Data(
            ##"{"id":"i1","status":"pending","draft":{"kind":"expense","amount":45000},"suggestion":\##(suggestion)}"##.utf8))
    }

    func testRuleSuggestionFillsTheDraftOnlyWhenItFits() throws {
        let fits = try item(##"{"category_id":"makan","account_id":"bca","note":"GoFood","rule_ids":["r"],"rule_names":["n"]}"##)
            .transactionDraft(accountId: nil, reference: reference)
        XCTAssertEqual(fits.categoryId, "makan")
        XCTAssertEqual(fits.accountId, "bca")
        XCTAssertEqual(fits.note, "GoFood")

        let wrong = try item(##"{"category_id":"gaji","account_id":"hilang"}"##)
            .transactionDraft(accountId: "bca", reference: reference)
        XCTAssertNil(wrong.categoryId)
        XCTAssertEqual(wrong.accountId, "bca")
    }

    func testRuleNeedsOneConditionAndOneResult() {
        var draft = RuleDraft()
        XCTAssertFalse(draft.isValid)
        draft.matchText = "  gofood "
        XCTAssertFalse(draft.isValid)
        draft.setCategoryId = "makan"
        XCTAssertTrue(draft.isValid)
        XCTAssertEqual(draft.cleaned.name, "gofood")
        XCTAssertEqual(draft.cleaned.matchText, "gofood")
    }

    func testEditingKeepsConditionsSetOnTheWeb() throws {
        let rule = try JSONCoding.decoder.decode(TransactionRule.self, from: Data(
            ##"{"id":"r1","name":"Besar","priority":5,"is_active":true,"match_text":null,"match_kind":null,"min_amount":1000000,"max_amount":null,"set_category_id":null,"set_account_id":null,"set_note":"cek"}"##.utf8))
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONCoding.encoder.encode(RuleDraft(rule).cleaned)) as? [String: Any])
        XCTAssertEqual(body["min_amount"] as? Int, 1_000_000)
        XCTAssertEqual(body["set_note"] as? String, "cek")
        XCTAssertEqual(body["priority"] as? Int, 5)
        XCTAssertTrue(RuleDraft(rule).isValid)
    }
}
