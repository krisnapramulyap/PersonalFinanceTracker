import Foundation
import JavaScriptCore

struct Ambiguity: Decodable, Hashable {
    let field: String
    let reason: String
}

struct ParsedItem: Decodable {
    let kind: DraftKind
    let amount: Decimal
    let description: String
    var categoryName: String? = nil
    var accountId: String? = nil
    var toAccountId: String? = nil
    var person: String? = nil
    let occurredAt: Date
    var ambiguities: [Ambiguity]? = nil
}

struct ReceiptItem: Codable, Hashable {
    let name: String
    let qty: Decimal
    let price: Decimal
}

struct ParsedReceipt: Decodable {
    var merchant: String? = nil
    var date: Date? = nil
    var total: Decimal? = nil
    var items: [ReceiptItem] = []
    var paymentMethod: String? = nil
    var categoryName: String? = nil
    var isTransferProof: Bool? = nil
    var totalCheck: String? = nil
}

/// Menjalankan parser web (Resources/SmartInput.js) di perangkat, tanpa jaringan.
@MainActor
final class SmartParser {
    static let shared = SmartParser()

    private let context: JSContext? = {
        guard let url = Bundle.main.url(forResource: "SmartInput", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8),
              let context = JSContext() else { return nil }
        context.evaluateScript(source)
        context.evaluateScript("""
        const accountsOf = (a) => a.map((x) => ({ id: x.id, name: x.name, type: x.type }));
        const call = {
          parse: (i) => SFT.parseTransactions(i.text, { accounts: accountsOf(i.accounts), categories: i.categories, now: new Date(i.now) }),
          receipt: (i) => SFT.parseReceiptText(i.text, new Date(i.now)),
          aiItems: (i) => SFT.fromAiItems(JSON.parse(i.raw).items ?? [], accountsOf(i.accounts), new Date(i.now)),
          aiReceipt: (i) => SFT.fromAiReceipt(JSON.parse(i.raw), new Date(i.now)),
          category: (i) => SFT.findCategoryId(i.categories, i.name, i.kind),
          investmentCsv: (i) => SFT.parseInvestmentCsv(i.text),
          period: (i) => {
            const cfg = { mode: "payday", paydayDay: i.payday };
            let p = SFT.periodFor(i.today, cfg);
            for (let k = 0; k < i.back; k++) p = SFT.periodFor(SFT.addDays(p.start, -1), cfg);
            return p;
          },
          modules: (i) => [...SFT.visibleModules(i.mode, i.overrides)],
          statement: (i) => {
            const grid = i.text != null ? SFT.parseCsv(i.text) : i.rows;
            const applied = SFT.applyTemplate(grid, i.template || SFT.detectTemplate(grid));
            const mapping = i.mapping || SFT.detectMapping(applied.grid);
            const result = SFT.normalizeRows(applied.grid, mapping, { defaultYear: i.year || undefined });
            return {
              template: applied.id, mapping, columns: applied.grid[Math.max(mapping.headerRow, 0)] || [], skipped: result.skipped.length,
              rows: result.rows.map((r) => ({ ...r, categoryId: SFT.suggestCategory(r.description, r.kind, i.categories) })),
            };
          },
        };
        """)
        return context
    }()

    func parse(_ text: String, accounts: [Account], categories: [Category], now: Date = .now) -> [ParsedItem] {
        run("parse", ["text": text, "accounts": accounts.map(Self.object),
                      "categories": categories.map { ["name": $0.name, "kind": $0.kind] }], now: now) ?? []
    }

    func receipt(_ text: String, now: Date = .now) -> ParsedReceipt? {
        run("receipt", ["text": text], now: now)
    }

    func items(fromAI data: Data, accounts: [Account], now: Date = .now) -> [ParsedItem] {
        run("aiItems", ["raw": String(decoding: data, as: UTF8.self), "accounts": accounts.map(Self.object)], now: now) ?? []
    }

    func receipt(fromAI data: Data, now: Date = .now) -> ParsedReceipt? {
        run("aiReceipt", ["raw": String(decoding: data, as: UTF8.self)], now: now)
    }

    func investmentCSV(_ text: String) -> ImportPreview? {
        run("investmentCsv", ["text": text], now: .now)
    }

    /// Mutasi rekening, memakai parser yang sama dengan web. `template` dan `mapping` nil berarti dideteksi.
    func statement(_ source: StatementSource, template: String? = nil, mapping: StatementMapping? = nil,
                   year: Int? = nil, categories: [Category]) -> Statement? {
        var input: [String: Any] = ["categories": categories.map {
            ["id": $0.id, "name": $0.name, "kind": $0.kind, "default_key": $0.defaultKey ?? ""]
        }]
        switch source {
        case .csv(let text): input["text"] = text
        case .table(let rows): input["rows"] = rows
        }
        if let template { input["template"] = template }
        if let mapping { input["mapping"] = mapping.object }
        if let year { input["year"] = year }
        return run("statement", input, now: .now)
    }

    /// Periode gajian yang memuat `today` (YYYY-MM-DD); `back` = sekian periode ke belakang.
    func paydayPeriod(today: String, payday: Int, back: Int = 0) -> FinancialPeriod? {
        run("period", ["today": today, "payday": payday, "back": back], now: .now)
    }

    /// Modul yang tampil untuk mode dan pilihan manual tertentu.
    func modules(mode: String, overrides: [String: Bool]) -> Set<String>? {
        let list: [String]? = run("modules", ["mode": mode, "overrides": overrides], now: .now)
        return list.map(Set.init)
    }

    func categoryID(named name: String?, kind: String, in categories: [Category]) -> String? {
        guard let name else { return nil }
        let list = categories.map { ["id": $0.id, "name": $0.name, "kind": $0.kind, "default_key": $0.defaultKey ?? ""] }
        let id: String? = run("category", ["categories": list, "name": name, "kind": kind], now: .now)
        return id?.isEmpty == false ? id : nil
    }

    private static func object(_ account: Account) -> [String: String] {
        ["id": account.id, "name": account.name, "type": account.type]
    }

    private func run<T: Decodable>(_ name: String, _ input: [String: Any], now: Date) -> T? {
        var input = input
        input["now"] = now.timeIntervalSince1970 * 1000
        guard let context,
              let data = try? JSONSerialization.data(withJSONObject: input) else { return nil }
        context.exception = nil
        let function = context.evaluateScript("(s) => JSON.stringify(call.\(name)(JSON.parse(s)))")
        let result = function?.call(withArguments: [String(decoding: data, as: UTF8.self)])
        guard context.exception == nil, let json = result?.toString() else { return nil }
        return try? JSONCoding.decoder.decode(T.self, from: Data(json.utf8))
    }
}
