import Foundation

// MARK: - Investasi (membeli investasi bukan pengeluaran; untung/rugi belum terealisasi bukan pemasukan)

enum AssetType {
    static let all = ["stock", "mutual_fund", "bond", "gold", "crypto", "deposit", "other"]

    static func title(_ type: String) -> String {
        ["stock": String(localized: "Saham"), "mutual_fund": String(localized: "Reksa dana"), "bond": String(localized: "Obligasi"), "gold": String(localized: "Emas"),
         "crypto": String(localized: "Kripto"), "deposit": String(localized: "Deposito")][type] ?? String(localized: "Lainnya")
    }
}

struct Holding: Decodable, Identifiable, Equatable {
    let id: String
    let accountId: String
    var accountName: String? = nil
    let name: String
    let assetType: String
    var symbol: String? = nil
    var units: Decimal? = nil
    let costBasis: Decimal
    let marketValue: Decimal
    let gain: Decimal
    var gainPct: Decimal? = nil
    var valuedAt: String? = nil
    var note: String? = nil
    let isActive: Bool
    var realized: Decimal? = nil
    var dividends: Decimal? = nil
    var tradeCount: Int? = nil
    /// Terisi bila harganya diambil server dari sumber terbuka.
    var externalSymbol: String? = nil
    var priceSource: String? = nil

    /// Dengan riwayat transaksi, unit dan modal dihitung server dan tidak boleh diisi manual.
    var hasTrades: Bool { (tradeCount ?? 0) > 0 }

    var averageCost: Decimal? {
        guard let units, units > 0 else { return nil }
        return costBasis / units
    }
}

struct PortfolioSummary: Decodable {
    let marketValue: Decimal
    let cost: Decimal
    let unrealized: Decimal
    var realized: Decimal? = nil
    var dividends: Decimal? = nil
}

struct Portfolio: Decodable {
    struct Account: Decodable, Identifiable {
        let id: String
        let name: String
        let balance: Decimal
    }

    let holdings: [Holding]
    let accounts: [Account]
    let summary: PortfolioSummary

    struct Slice: Identifiable, Equatable {
        let type: String
        let value: Decimal
        /// 0…1
        let share: Double
        var id: String { type }
    }

    /// Alokasi nilai pasar aset aktif per jenis, terbesar dulu.
    static func allocation(_ holdings: [Holding]) -> [Slice] {
        let active = holdings.filter { $0.isActive && $0.marketValue > 0 }
        let total = active.reduce(Decimal(0)) { $0 + $1.marketValue }
        guard total > 0 else { return [] }
        return Dictionary(grouping: active, by: \.assetType)
            .map { type, items in
                let value = items.reduce(Decimal(0)) { $0 + $1.marketValue }
                return Slice(type: type, value: value, share: NSDecimalNumber(decimal: value / total).doubleValue)
            }
            .sorted { ($0.value, $1.type) > ($1.value, $0.type) }
    }
}

struct Trade: Decodable, Identifiable {
    let id: String
    let tradeType: String
    var units: Decimal? = nil
    var price: Decimal? = nil
    let amount: Decimal
    let fee: Decimal
    let occurredAt: Date
    var note: String? = nil
    var transferId: String? = nil
    var transactionId: String? = nil

    var movedCash: Bool { transferId != nil || transactionId != nil }

    static func title(_ type: String) -> String {
        ["buy": String(localized: "Beli"), "sell": String(localized: "Jual"), "dividend": String(localized: "Dividen")][type] ?? type
    }
}

struct TradeList: Decodable {
    let rows: [Trade]
}

struct PriceEntry: Decodable, Identifiable {
    let id: String
    let price: Decimal
    let asOf: String
}

struct PriceList: Decodable {
    let rows: [PriceEntry]
}

/// Asal dan umur nilai pasar: diambil otomatis (aset berkode) atau diisi pengguna.
enum ValueFreshness: Equatable {
    /// Harga terakhir diambil server (Frankfurter, atau IDX Edge untuk saham BEI).
    case automatic(asOf: String, isStale: Bool)
    /// Nilai pasar atau harga yang diisi pengguna.
    case manual(asOf: String, isStale: Bool)
    /// Belum pernah ada harga: memakai harga transaksi terakhir.
    case estimated
    case unavailable

    static let staleAfterDays = 7

    init(holding: Holding, hasPrices: Bool, now: Date = .now) {
        if holding.marketValue == 0 && (holding.units ?? 0) > 0 {
            self = .unavailable
        } else if holding.hasTrades && !hasPrices {
            self = .estimated
        } else if let asOf = holding.valuedAt, let date = Format.date(isoDay: asOf) {
            let days = Format.calendar.dateComponents([.day], from: Format.calendar.startOfDay(for: date),
                                                      to: Format.calendar.startOfDay(for: now)).day ?? 0
            let isStale = days > Self.staleAfterDays
            self = ["frankfurter", "idx", "emas"].contains(holding.priceSource) ? .automatic(asOf: asOf, isStale: isStale) : .manual(asOf: asOf, isStale: isStale)
        } else {
            self = .unavailable
        }
    }

    var text: String {
        switch self {
        case .automatic(let asOf, let isStale):
            String(localized: "Harga otomatis · per \(Format.day(isoDay: asOf))") + (isStale ? String(localized: " · sudah lama") : "")
        case .manual(let asOf, let isStale):
            String(localized: "Diisi manual · per \(Format.day(isoDay: asOf))") + (isStale ? String(localized: " · sudah lama") : "")
        case .estimated: String(localized: "Perkiraan dari harga transaksi terakhir")
        case .unavailable: String(localized: "Nilai belum diisi")
        }
    }
}

// MARK: - Permintaan

struct NewHolding: Encodable {
    let accountId: String
    let name: String
    let assetType: String
    let symbol: String?
    let units: Decimal?
    let costBasis: Decimal
    let marketValue: Decimal
    let note: String?
    var externalSymbol: String? = nil
    var priceDivisor: Decimal? = nil
}

struct PriceRefresh: Decodable {
    let updated: Int
    var failed: [String] = []
}

/// PATCH: kolom posisi yang nil tidak dikirim; `symbol` dan `note` selalu dikirim agar bisa dikosongkan.
struct HoldingChange: Encodable {
    var name: String
    var assetType: String
    var symbol: String?
    var note: String?
    var units: Decimal? = nil
    var costBasis: Decimal? = nil
    var marketValue: Decimal? = nil
    var valuedAt: String? = nil

    private enum Keys: String, CodingKey {
        case name, assetType, symbol, note, units, costBasis, marketValue, valuedAt
    }

    func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: Keys.self)
        try values.encode(name, forKey: .name)
        try values.encode(assetType, forKey: .assetType)
        try values.encode(symbol, forKey: .symbol)
        try values.encode(note, forKey: .note)
        try values.encodeIfPresent(units, forKey: .units)
        try values.encodeIfPresent(costBasis, forKey: .costBasis)
        try values.encodeIfPresent(marketValue, forKey: .marketValue)
        try values.encodeIfPresent(valuedAt, forKey: .valuedAt)
    }
}

struct HoldingActive: Encodable {
    let isActive: Bool
}

struct NewTrade: Encodable, Equatable {
    let tradeType: String
    let units: Decimal?
    let price: Decimal?
    let amount: Decimal?
    let fee: Decimal
    let occurredAt: Date
    let note: String?
    let cashAccountId: String?
    let clientRef: String

    /// nil selama isian belum cukup.
    init?(type: String, units: Decimal?, price: Decimal?, total: Decimal?, fee: Decimal?,
          occurredAt: Date, note: String, cashAccountId: String, clientRef: String) {
        let isDividend = type == "dividend"
        let total = (total ?? 0) > 0 ? total : nil
        if isDividend {
            guard total != nil else { return nil }
        } else {
            guard let units, units > 0, total != nil || (price ?? 0) > 0 else { return nil }
        }
        tradeType = type
        self.units = isDividend ? nil : units
        self.price = isDividend ? nil : price
        amount = total
        self.fee = isDividend ? 0 : fee ?? 0
        self.occurredAt = occurredAt
        self.note = note.isEmpty ? nil : String(note.prefix(300))
        self.cashAccountId = cashAccountId.isEmpty ? nil : cashAccountId
        self.clientRef = clientRef
    }
}

struct NewPrice: Encodable {
    let price: Decimal
    let asOf: String
}

// MARK: - Impor CSV (diurai oleh parser web di perangkat; tidak menggerakkan kas)

struct ImportRow: Codable, Equatable {
    let date: String
    let type: String
    let name: String
    var symbol: String? = nil
    var units: Decimal? = nil
    var price: Decimal? = nil
    var amount: Decimal? = nil
    let fee: Decimal
}

struct ImportPreview: Decodable {
    struct Problem: Decodable, Equatable {
        let line: Int
        let message: String
    }

    let rows: [ImportRow]
    let errors: [Problem]

    /// Batas server per sekali impor.
    static let maxRows = 500
}

struct ImportRequest: Encodable {
    let accountId: String
    let rows: [ImportRow]
}

struct ImportOutcome: Decodable {
    let added: Int
    let skipped: Int
}
