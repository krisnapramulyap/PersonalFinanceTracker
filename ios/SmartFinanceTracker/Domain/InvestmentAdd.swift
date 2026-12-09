import Foundation

// MARK: - Tambah investasi per jenis

enum InvestmentKind: String, CaseIterable, Identifiable {
    case gold, mutualFund, stock, deposit, sbn, crypto, other

    var id: String { rawValue }

    var assetType: String {
        switch self {
        case .gold: "gold"
        case .mutualFund: "mutual_fund"
        case .stock: "stock"
        case .deposit: "deposit"
        case .sbn: "bond"
        case .crypto: "crypto"
        case .other: "other"
        }
    }

    var title: String {
        self == .sbn ? "SBN" : AssetType.title(assetType)
    }

    var subtitle: String {
        switch self {
        case .gold: String(localized: "Dalam gram, harga dunia atau per merek")
        case .mutualFund: String(localized: "Nilainya Anda perbarui sendiri")
        case .stock: String(localized: "Bursa Indonesia atau luar negeri")
        case .deposit: String(localized: "Pokok, bunga, dan jatuh tempo")
        case .sbn: String(localized: "ORI, SR, SBR, ST, FR")
        case .crypto: String(localized: "Koin utama, harga otomatis")
        case .other: String(localized: "Aset lain, isi sendiri")
        }
    }

    var symbolName: String {
        switch self {
        case .gold: "circle.hexagongrid.fill"
        case .mutualFund: "chart.pie.fill"
        case .stock: "chart.line.uptrend.xyaxis"
        case .deposit: "lock.fill"
        case .sbn: "building.columns.fill"
        case .crypto: "bitcoinsign.circle.fill"
        case .other: "square.grid.2x2.fill"
        }
    }
}

/// Sumber harga emas: harga dunia (XAU, Frankfurter) atau buyback merek (server: Emas API ID, butuh kunci di server).
struct GoldPricing: Identifiable, Hashable {
    let code: String
    let name: String
    var id: String { code }

    static let world = GoldPricing(code: "XAU", name: String(localized: "Harga emas dunia"))
    static let brands: [GoldPricing] = [
        .init(code: "GLDANTAM", name: "Antam"), .init(code: "GLDGALERI", name: "Galeri 24"), .init(code: "GLDUBS", name: "UBS"),
        .init(code: "GLDEMASKU", name: "Emasku"), .init(code: "GLDWARIS", name: "Waris Sampoerna"),
        .init(code: "GLDKHALIM", name: "King Halim"), .init(code: "GLDLOTUS", name: "Lotus Archi"), .init(code: "GLDSEMAR", name: "Semar"),
    ]

    var isWorld: Bool { self == Self.world }
    /// Harga merek sudah per gram; XAU per troy ounce.
    var priceDivisor: Decimal { isWorld ? PricedAsset.gramsPerTroyOunce : 1 }
}

/// Aset yang harganya bisa diambil server dari Frankfurter (`external_symbol`).
struct PricedAsset: Identifiable, Hashable {
    let code: String
    let name: String
    var id: String { code }

    /// Harga XAU per troy ounce; dibagi agar menjadi per gram.
    static let gramsPerTroyOunce = Decimal(string: "31.1034768")!
    static let gold = PricedAsset(code: "XAU", name: "Emas")

    /// Hanya koin yang benar-benar dijawab Frankfurter (dicek Desember 2026). BNB, DOGE, dan TRX tidak tersedia.
    static let coins: [PricedAsset] = [
        .init(code: "BTC", name: "Bitcoin"), .init(code: "ETH", name: "Ethereum"), .init(code: "SOL", name: "Solana"),
        .init(code: "XRP", name: "XRP"), .init(code: "ADA", name: "Cardano"), .init(code: "USDT", name: "Tether"),
        .init(code: "USDC", name: "USD Coin"), .init(code: "LTC", name: "Litecoin"), .init(code: "BCH", name: "Bitcoin Cash"),
        .init(code: "LINK", name: "Chainlink"), .init(code: "AVAX", name: "Avalanche"), .init(code: "XLM", name: "Stellar"),
    ]

    static func search(_ text: String) -> [PricedAsset] {
        let query = text.trimmingCharacters(in: .whitespaces)
        guard !query.isEmpty else { return coins }
        return coins.filter { $0.code.localizedCaseInsensitiveContains(query) || $0.name.localizedCaseInsensitiveContains(query) }
    }
}

/// Saham BEI ditandai `IDX` + kode 4 huruf agar server tidak tertukar dengan kode kripto atau ticker luar negeri.
enum IdxStock {
    static func priceSymbol(_ code: String) -> String? {
        let code = code.trimmingCharacters(in: .whitespaces).uppercased()
        return code.range(of: "^[A-Z]{4}$", options: .regularExpression) == nil ? nil : "IDX" + code
    }
}

/// Posisi yang akan dibuat beserta pembeliannya (bila jenisnya berunit).
struct InvestmentDraft: Equatable {
    var name: String
    var assetType: String
    var symbol: String? = nil
    var units: Decimal? = nil
    /// Modal; juga nilai awal bila nilai sekarang tidak diisi.
    var cost: Decimal
    var value: Decimal? = nil
    var externalSymbol: String? = nil
    var priceDivisor: Decimal? = nil
    var note: String? = nil

    func holding(accountId: String) -> NewHolding {
        NewHolding(accountId: accountId, name: String(name.prefix(80)), assetType: assetType, symbol: symbol,
                   units: units, costBasis: cost, marketValue: value ?? cost, note: note.map { String($0.prefix(300)) },
                   externalSymbol: externalSymbol, priceDivisor: priceDivisor)
    }

    /// Mencatat sejak kapan dimiliki. Tanpa `cashAccountId` tidak ada uang yang berpindah;
    /// dengan rekening kas, server membuat transfer (bukan pengeluaran).
    func firstTrade(since: Date, cashAccountId: String, clientRef: String) -> NewTrade? {
        guard let units, units > 0, cost > 0 else { return nil }
        return NewTrade(type: "buy", units: units, price: nil, total: cost, fee: nil, occurredAt: since,
                        note: "", cashAccountId: cashAccountId, clientRef: clientRef)
    }
}

enum InvestmentMath {
    static let lotSize: Decimal = 100

    static func rounded(_ value: Decimal, scale: Int = 2) -> Decimal {
        var input = value
        var output = Decimal()
        NSDecimalRound(&output, &input, scale, .plain)
        return output
    }

    static func maturity(from start: Date, months: Int) -> Date {
        Format.calendar.date(byAdding: .month, value: months, to: start) ?? start
    }

    /// Bunga bersih selama `months` bulan. Hanya perkiraan untuk ditampilkan, tidak dicatat sebagai pemasukan.
    static func netInterest(principal: Decimal, annualPercent: Decimal, months: Int, taxPercent: Decimal) -> Decimal {
        let gross = principal * annualPercent / 100 * Decimal(months) / 12
        return rounded(gross * (100 - taxPercent) / 100)
    }
}

// MARK: - Kalkulator nominal

/// Papan angka dengan + − × ÷. Perkalian dan pembagian didahulukan.
struct AmountCalculator: Equatable {
    private(set) var tokens: [String] = []

    init(_ value: Decimal? = nil) {
        if let value, value > 0 { tokens = [NSDecimalNumber(decimal: InvestmentMath.rounded(value, scale: 0)).stringValue] }
    }

    private static let operators: Set<String> = ["+", "−", "×", "÷"]

    var display: String {
        tokens.isEmpty ? "0" : tokens.map { Self.operators.contains($0) ? " \($0) " : Self.grouped($0) }.joined()
    }

    private static func grouped(_ digits: String) -> String {
        (Decimal(string: digits) ?? 0).formatted(.number.locale(Format.locale))
    }

    mutating func press(_ key: String) {
        switch key {
        case "C": tokens = []
        case "⌫":
            guard let last = tokens.popLast() else { return }
            if !Self.operators.contains(last), last.count > 1 { tokens.append(String(last.dropLast())) }
        case "=":
            if let result { self = AmountCalculator(result) }
        case "+", "−", "×", "÷":
            guard let last = tokens.last else { return }
            if Self.operators.contains(last) { tokens[tokens.count - 1] = key } else { tokens.append(key) }
        default:
            guard key.allSatisfy(\.isNumber) else { return }
            var number = ""
            if let last = tokens.last, !Self.operators.contains(last) { number = tokens.removeLast() }
            let joined = String((number + key).drop { $0 == "0" })
            tokens.append(joined.isEmpty ? "0" : String(joined.prefix(13)))
        }
    }

    /// nil bila kosong, membagi nol, hasilnya negatif, atau di luar batas nominal.
    var result: Decimal? {
        var items = tokens
        if let last = items.last, Self.operators.contains(last) { items.removeLast() }
        guard let first = items.first, var term = Decimal(string: first) else { return nil }
        var total: Decimal = 0
        var sign: Decimal = 1
        var index = 1
        while index + 1 < items.count {
            guard let next = Decimal(string: items[index + 1]) else { return nil }
            switch items[index] {
            case "×": term *= next
            case "÷":
                guard next != 0 else { return nil }
                term /= next
            default:
                total += sign * term
                sign = items[index] == "+" ? 1 : -1
                term = next
            }
            index += 2
        }
        total += sign * term
        guard total >= 0, total <= 9_999_999_999_999 else { return nil }
        return InvestmentMath.rounded(total, scale: 0)
    }
}
