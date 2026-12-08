import XCTest
@testable import SmartFinanceTracker

@MainActor
final class TrackingTests: XCTestCase {
    private func widgets(_ ids: [String]) -> [WidgetPref] { ids.map { WidgetPref(id: $0, visible: true) } }

    func testModesHideTheSameModulesAsTheWeb() {
        var state = TrackingState(trackingMode: "simple")
        XCTAssertFalse(state.shows("budgets"))
        state.enabledModules = ["investments": true]
        XCTAssertTrue(state.shows("investments"))
        state = TrackingState(trackingMode: "standard")
        XCTAssertTrue(state.shows("reports"))
        XCTAssertFalse(state.shows("debts"))
        XCTAssertTrue(TrackingState().shows("assistant"))
    }

    func testOnlyChoicesThatDifferFromTheModeAreStored() {
        let state = TrackingState(trackingMode: "standard", enabledModules: ["debts": true])
        XCTAssertEqual(state.overrides(setting: "debts", to: false), [:])
        XCTAssertEqual(state.overrides(setting: "reports", to: false), ["debts": true, "reports": false])
    }

    func testReorderingKeepsWebOnlyWidgetsInPlace() {
        let state = TrackingState(widgets: widgets(["networth", "position", "cashflow", "by_category", "monthly", "recent"]))
        XCTAssertEqual(state.phoneOrder.map(\.id), ["networth", "by_category", "recent"])
        let next = state.widgets(replacingPhone: widgets(["recent", "networth", "by_category"]))
        XCTAssertEqual(next.map(\.id), ["recent", "position", "cashflow", "networth", "monthly", "by_category"])
        // Tanpa jawaban server semua widget iPhone tampil.
        XCTAssertEqual(TrackingState().phoneOrder.map(\.id), TrackingState.phoneWidgets)
        XCTAssertTrue(TrackingState().showsWidget("recent"))
    }

    func testResetSendsNullAndKeepsServerNames() throws {
        func object(_ patch: TrackingPatch) throws -> [String: Any] {
            try XCTUnwrap(JSONSerialization.jsonObject(with: JSONCoding.encoder.encode(patch)) as? [String: Any])
        }
        let reset = try object(TrackingPatch(enabledModules: [:], resetsWidgets: true))
        XCTAssertTrue(reset["dashboard_widgets"] is NSNull)
        XCTAssertNotNil(reset["enabled_modules"])
        XCTAssertNil(reset["tracking_mode"])
        let mode = try object(TrackingPatch(trackingMode: "simple"))
        XCTAssertEqual(mode["tracking_mode"] as? String, "simple")
        XCTAssertNil(mode["dashboard_widgets"])
    }

    func testServerAnswerDecodes() throws {
        let json = #"{"tracking_mode":"simple","enabled_modules":{"investments":true},"dashboard_widgets":null,"widgets":[{"id":"recent","visible":false}]}"#
        let state = try JSONCoding.decoder.decode(TrackingState.self, from: Data(json.utf8))
        XCTAssertEqual(state.enabledModules, ["investments": true])
        XCTAssertFalse(state.showsWidget("recent"))
    }
}
