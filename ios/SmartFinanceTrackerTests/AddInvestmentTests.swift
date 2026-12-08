import XCTest
@testable import SmartFinanceTracker

@MainActor
final class AddInvestmentTests: XCTestCase {
    private func type(_ keys: [String]) -> AmountCalculator {
        var calculator = AmountCalculator()
        keys.forEach { calculator.press($0) }
        return calculator
    }

    func testCalculatorFollowsOperatorPrecedence() {
        XCTAssertEqual(type(["2", "000", "+", "3", "×", "5", "00"]).result, 3_500)
        XCTAssertEqual(type(["1", "000", "÷", "3"]).result, 333)
        XCTAssertEqual(type(["5", "+"]).result, 5)
        XCTAssertEqual(type(["5", "+", "−", "2"]).result, 3)
        XCTAssertNil(type(["5", "÷", "0"]).result)
        XCTAssertNil(type(["5", "−", "9"]).result)
        XCTAssertNil(type([]).result)
        XCTAssertEqual(type(["000", "7"]).result, 7)
        XCTAssertEqual(type(["1", "2", "⌫"]).result, 1)
        XCTAssertEqual(type(["2", "×", "4", "=", "0"]).result, 80)
        XCTAssertEqual(type(["1", "500", "000"]).display, "1.500.000")
    }

    func testBrandGoldIsPricedPerGramDirectly() {
        XCTAssertEqual(GoldPricing.world.priceDivisor, PricedAsset.gramsPerTroyOunce)
        for brand in GoldPricing.brands {
            XCTAssertEqual(brand.priceDivisor, 1)
            XCTAssertTrue(brand.code.hasPrefix("GLD") && brand.code.count <= 10, brand.code)
        }
    }

    func testGoldIsPricedPerGramAndKeepsCashUntouched() throws {
        let draft = InvestmentDraft(name: "Emas", assetType: "gold", units: 5, cost: 10_000_000,
                                    externalSymbol: "XAU", priceDivisor: PricedAsset.gramsPerTroyOunce)
        let body = String(decoding: try JSONCoding.encoder.encode(draft.holding(accountId: "a4")), as: UTF8.self)
        XCTAssertTrue(body.contains(#""external_symbol":"XAU""#), body)
        XCTAssertTrue(body.contains(#""price_divisor":31.1034768"#), body)
        XCTAssertTrue(body.contains(#""market_value":10000000"#), body)

        let owned = try XCTUnwrap(draft.firstTrade(since: .now, cashAccountId: "", clientRef: "r1"))
        XCTAssertNil(owned.cashAccountId)
        XCTAssertEqual(owned.amount, 10_000_000)
        XCTAssertEqual(owned.units, 5)
        XCTAssertEqual(draft.firstTrade(since: .now, cashAccountId: "a1", clientRef: "r1")?.cashAccountId, "a1")
    }

    func testAssetsWithoutUnitsHaveNoTrade() {
        let draft = InvestmentDraft(name: "RDPU", assetType: "mutual_fund", cost: 1_000_000, value: 1_100_000)
        XCTAssertEqual(draft.holding(accountId: "a4").marketValue, 1_100_000)
        XCTAssertNil(draft.holding(accountId: "a4").externalSymbol)
        XCTAssertNil(draft.firstTrade(since: .now, cashAccountId: "", clientRef: "r1"))
    }

    func testInterestEstimateAndMaturity() throws {
        XCTAssertEqual(InvestmentMath.netInterest(principal: 10_000_000, annualPercent: 6, months: 6, taxPercent: 20), 240_000)
        XCTAssertEqual(InvestmentMath.netInterest(principal: 12_000_000, annualPercent: 6, months: 1, taxPercent: 10), 54_000)
        let start = try XCTUnwrap(Format.date(isoDay: "2026-12-08"))
        XCTAssertEqual(Format.isoDay(InvestmentMath.maturity(from: start, months: 6)), "2027-06-08")
    }

    func testCoinSearchAndKinds() {
        XCTAssertEqual(PricedAsset.search("bit").map(\.code), ["BTC", "BCH"])
        XCTAssertEqual(PricedAsset.search(" sol ").map(\.code), ["SOL"])
        XCTAssertTrue(PricedAsset.search("DOGE").isEmpty)
        XCTAssertTrue(PricedAsset.coins.allSatisfy { $0.code.range(of: "^[A-Z0-9]{2,10}$", options: .regularExpression) != nil })
        XCTAssertEqual(Set(InvestmentKind.allCases.map(\.assetType)), Set(AssetType.all))
    }

    func testAutomaticPriceIsLabelledAsAutomatic() throws {
        let json = #"{"id":"h1","account_id":"a4","name":"Emas","asset_type":"gold","units":5,"cost_basis":1,"market_value":2,"gain":1,"valued_at":"2026-12-08","is_active":true,"external_symbol":"XAU","price_source":"frankfurter"}"#
        let holding = try JSONCoding.decoder.decode(Holding.self, from: Data(json.utf8))
        XCTAssertEqual(holding.externalSymbol, "XAU")
        XCTAssertEqual(ValueFreshness(holding: holding, hasPrices: true, now: try XCTUnwrap(Format.date(isoDay: "2026-12-08"))),
                       .automatic(asOf: "2026-12-08", isStale: false))
    }

    func testIndonesianStockSymbolIsPrefixed() throws {
        XCTAssertEqual(IdxStock.priceSymbol(" bbca "), "IDXBBCA")
        XCTAssertEqual(IdxStock.priceSymbol("LINK"), "IDXLINK")
        XCTAssertNil(IdxStock.priceSymbol("AAP"))
        XCTAssertNil(IdxStock.priceSymbol("BRK.B"))
        let json = #"{"id":"h1","account_id":"a4","name":"BBCA","asset_type":"stock","units":500,"cost_basis":1,"market_value":2,"gain":1,"valued_at":"2026-12-08","is_active":true,"external_symbol":"IDXBBCA","price_source":"idx"}"#
        let holding = try JSONCoding.decoder.decode(Holding.self, from: Data(json.utf8))
        XCTAssertEqual(ValueFreshness(holding: holding, hasPrices: true, now: try XCTUnwrap(Format.date(isoDay: "2026-12-08"))),
                       .automatic(asOf: "2026-12-08", isStale: false))
    }
}
