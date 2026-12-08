import XCTest
@testable import SmartFinanceTracker

@MainActor
final class InvestmentTests: XCTestCase {
    private func holding(_ extra: String = "", type: String = "stock", value: Int = 1_200_000, trades: Int = 0,
                         valuedAt: String = "2026-12-01", id: String = "h1", active: Bool = true) throws -> Holding {
        let json = ##"{"id":"\##(id)","account_id":"a4","name":"Uji","asset_type":"\##(type)","units":100,"cost_basis":1000000,"market_value":\##(value),"gain":200000,"gain_pct":20,"valued_at":"\##(valuedAt)","is_active":\##(active),"trade_count":\##(trades)\##(extra)}"##
        return try JSONCoding.decoder.decode(Holding.self, from: Data(json.utf8))
    }

    func testAverageCostAndPortfolioDecoding() throws {
        XCTAssertEqual(try holding().averageCost, 10_000)
        let portfolio = try JSONCoding.decoder.decode(Portfolio.self, from: Data(##"{"holdings":[],"accounts":[{"id":"a4","name":"RDN","balance":0}],"summary":{"market_value":1200000,"cost":1000000,"unrealized":200000,"realized":0,"dividends":5000}}"##.utf8))
        XCTAssertEqual(portfolio.summary.unrealized, 200_000)
        XCTAssertEqual(portfolio.summary.dividends, 5_000)
    }

    func testAllocationGroupsActiveHoldingsByType() throws {
        let slices = Portfolio.allocation([
            try holding(value: 100, id: "1"), try holding(value: 200, id: "2"),
            try holding(type: "gold", value: 100, id: "3"), try holding(type: "crypto", value: 999, id: "4", active: false),
        ])
        XCTAssertEqual(slices.map(\.type), ["stock", "gold"])
        XCTAssertEqual(slices.map(\.share), [0.75, 0.25])
        XCTAssertTrue(Portfolio.allocation([]).isEmpty)
    }

    func testValueFreshnessIsLabelledHonestly() throws {
        let now = try XCTUnwrap(Format.date(isoDay: "2026-12-08"))
        XCTAssertEqual(ValueFreshness(holding: try holding(), hasPrices: false, now: now),
                       .manual(asOf: "2026-12-01", isStale: false))
        XCTAssertEqual(ValueFreshness(holding: try holding(valuedAt: "2026-11-30"), hasPrices: true, now: now),
                       .manual(asOf: "2026-11-30", isStale: true))
        XCTAssertEqual(ValueFreshness(holding: try holding(trades: 2), hasPrices: false, now: now), .estimated)
        XCTAssertEqual(ValueFreshness(holding: try holding(value: 0), hasPrices: false, now: now), .unavailable)
    }

    func testTradeNeedsUnitsAndPriceOrTotal() throws {
        func make(_ type: String, units: Decimal? = nil, price: Decimal? = nil, total: Decimal? = nil, cash: String = "") -> NewTrade? {
            NewTrade(type: type, units: units, price: price, total: total, fee: 1500, occurredAt: .now,
                     note: "", cashAccountId: cash, clientRef: "r1")
        }
        XCTAssertNil(make("buy", price: 100))
        XCTAssertNil(make("buy", units: 10))
        XCTAssertNil(make("dividend"))
        XCTAssertNil(make("buy", units: 10)?.price)
        let dividend = try XCTUnwrap(make("dividend", units: 10, price: 5, total: 25_000, cash: "a1"))
        XCTAssertNil(dividend.units)
        XCTAssertEqual(dividend.fee, 0)
        let buy = try XCTUnwrap(make("buy", units: Decimal(string: "0.12345678"), price: Decimal(string: "1520.5")))
        let json = String(decoding: try JSONCoding.encoder.encode(buy), as: UTF8.self)
        XCTAssertTrue(json.contains(##""trade_type":"buy""##))
        XCTAssertTrue(json.contains(##""units":0.12345678"##))
        XCTAssertTrue(json.contains(##""client_ref":"r1""##))
        XCTAssertFalse(json.contains("cash_account_id"))  // tanpa gerakan kas
        XCTAssertFalse(json.contains(##""amount""##))     // server menghitung unit × harga
    }

    func testEditingCanClearSymbolWithoutTouchingPosition() throws {
        let change = HoldingChange(name: "Uji", assetType: "gold", symbol: nil, note: nil)
        let json = String(decoding: try JSONCoding.encoder.encode(change), as: UTF8.self)
        XCTAssertTrue(json.contains(##""symbol":null"##))
        XCTAssertFalse(json.contains("cost_basis"))
        XCTAssertFalse(json.contains("market_value"))
    }

    func testUnitsKeepEightDecimalsButMoneyKeepsTwo() {
        XCTAssertEqual(MoneyText.clean("0,123456789", decimals: 8), "0,12345678")
        XCTAssertEqual(MoneyText.clean("10,555"), "10,55")
        XCTAssertEqual(MoneyText.string(Decimal(string: "0.12345678")!, decimals: 8), "0,12345678")
    }

    func testCSVIsReadByTheWebParser() throws {
        let csv = "tanggal;jenis;nama;unit;harga;biaya\n01/12/2026;beli;Reksa Uji;12,5;1.520,50;0\nsalah;beli;X;1;1;0"
        let preview = try XCTUnwrap(SmartParser.shared.investmentCSV(csv))
        XCTAssertEqual(preview.rows, [ImportRow(date: "2026-12-01", type: "buy", name: "Reksa Uji",
                                                units: Decimal(string: "12.5"), price: Decimal(string: "1520.5"), fee: 0)])
        XCTAssertEqual(preview.errors, [.init(line: 3, message: "Tanggal tidak valid.")])
    }
}
