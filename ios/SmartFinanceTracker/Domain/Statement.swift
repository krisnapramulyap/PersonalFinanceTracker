import Foundation

enum StatementSource {
    case csv(String)
    case table([[String]])
}

/// Kolom mana berisi apa; -1 berarti tidak ada. Sama dengan `Mapping` di web.
struct StatementMapping: Decodable, Equatable {
    var date, description, debit, credit, amount, type, headerRow: Int

    var object: [String: Int] {
        ["date": date, "description": description, "debit": debit, "credit": credit,
         "amount": amount, "type": type, "headerRow": headerRow]
    }
}

struct Statement: Decodable {
    struct Row: Decodable {
        let date: String
        let description: String
        let amount: Decimal
        let kind: String
        let categoryId: String?
    }

    static let maxRows = 2_000

    let template: String
    let mapping: StatementMapping
    let columns: [String]
    let skipped: Int
    let rows: [Row]
}

/// Baris yang dikirim ke `import/check` dan `import/commit`.
struct ImportEntry: Encodable {
    let date: String
    let kind: String
    let amount: Decimal
    let description: String
    var categoryId: String? = nil
}

struct ImportCheck: Encodable {
    let accountId: String
    let rows: [ImportEntry]
}

struct ImportCommit: Encodable {
    let accountId: String
    let fileName: String
    let tz: String
    let rows: [ImportEntry]
}

struct ImportRecord: Decodable, Identifiable {
    let id: String
    let fileName: String
    let accountName: String?
    let importedCount: Int
    let skippedCount: Int
    /// Transaksi dari impor ini yang masih ada.
    let remaining: Int
    let createdAt: Date
}

struct ImportHistory: Decodable { let rows: [ImportRecord] }

struct Insights: Decodable {
    struct Item: Decodable, Identifiable {
        let id: String
        let tone: String
        let title: String
        let detail: String
    }
    let insights: [Item]
}
