import XCTest
@testable import SmartFinanceTracker

@MainActor
final class StatementTests: XCTestCase {
    private let csv = """
    Rekening: 1234;;;;
    Tanggal;Keterangan;Debit;Kredit;Saldo
    01/03/2025;TRF GAJI PT ABC;;7.000.000,00;7.100.000,00
    02/03/2025;INDOMARET;25.000,50;;7.075.000,00
    ;Total;25.000;7.000.000;
    """

    func testStatementIsReadLikeTheWeb() throws {
        let statement = try XCTUnwrap(SmartParser.shared.statement(.csv(csv), categories: []))
        XCTAssertEqual(statement.mapping.headerRow, 1)
        XCTAssertEqual(statement.rows.map(\.kind), ["income", "expense"])
        XCTAssertEqual(statement.rows.map(\.date), ["2025-03-01", "2025-03-02"])
        XCTAssertEqual(statement.rows[1].amount, Decimal(string: "25000.5"))
        XCTAssertEqual(statement.skipped, 1)
        XCTAssertEqual(statement.columns[1], "Keterangan")
    }

    func testChosenColumnsOverrideDetection() throws {
        var mapping = try XCTUnwrap(SmartParser.shared.statement(.csv(csv), categories: [])).mapping
        mapping.credit = -1
        let statement = try XCTUnwrap(SmartParser.shared.statement(.csv(csv), mapping: mapping, categories: []))
        XCTAssertEqual(statement.rows.map(\.kind), ["expense"])
    }

    func testExcelTableUsesTheSameRules() throws {
        let table = [["Date", "Description", "Amount"], ["2025-03-02", "Kopi", "-30000.00"]]
        let statement = try XCTUnwrap(SmartParser.shared.statement(.table(table), categories: []))
        XCTAssertEqual(statement.rows.first?.kind, "expense")
        XCTAssertEqual(statement.rows.first?.amount, 30_000)
    }

    func testCommitBodyUsesServerNames() throws {
        let body = ImportCommit(accountId: "a", fileName: "m.csv", tz: "Asia/Jakarta",
                                rows: [ImportEntry(date: "2025-03-02", kind: "expense", amount: 30_000, description: "Kopi", categoryId: "c")])
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONCoding.encoder.encode(body)) as? [String: Any])
        XCTAssertEqual(object["account_id"] as? String, "a")
        XCTAssertEqual(object["file_name"] as? String, "m.csv")
        let row = try XCTUnwrap((object["rows"] as? [[String: Any]])?.first)
        XCTAssertEqual(row["category_id"] as? String, "c")
        XCTAssertEqual(row["amount"] as? Int, 30_000)
    }
}
