import Foundation

// Bentuk respons mengikuti rute di src/app/api. Uang selalu Decimal.

struct User: Decodable {
    let id: String
    let email: String
    let name: String
}

struct TokenResponse: Decodable {
    let token: String
    let refreshToken: String?
    let user: User
}

struct RefreshResponse: Decodable {
    let token: String
    let refreshToken: String
}

struct LoginRequest: Encodable {
    let email: String
    let password: String
    let deviceName: String
}

struct RefreshRequest: Encodable {
    let refreshToken: String
}

/// Satu sesi aktif dari GET /auth/sessions.
struct DeviceSession: Decodable, Identifiable {
    let id: String
    let kind: String
    let label: String?
    let userAgent: String?
    let lastUsedAt: Date
    let current: Bool

    var title: String {
        if let label, !label.isEmpty { return label }
        return kind == "web" ? "Peramban web" : "Perangkat"
    }
}

struct DeviceSessionList: Decodable {
    let sessions: [DeviceSession]
}

struct Account: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let type: String
    let balance: Decimal
    var pocketsTotal: Decimal? = nil
    var unallocated: Decimal? = nil

    /// Uang yang bisa langsung dipakai: tanpa kartu kredit dan rekening investasi.
    var isLiquid: Bool { type != "credit" && type != "investment" }

    var typeTitle: String {
        switch type {
        case "cash": "Tunai"
        case "bank": "Bank"
        case "ewallet": "Dompet digital"
        case "savings": "Tabungan"
        case "credit": "Kartu kredit"
        case "investment": "Investasi"
        default: "Lainnya"
        }
    }
}

extension [Account] {
    var liquidBalance: Decimal { filter(\.isLiquid).reduce(0) { $0 + $1.balance } }
}

struct Category: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let kind: String
}

struct ReferenceData: Decodable {
    let accounts: [Account]
    let categories: [Category]
}

enum TxKind: String, Decodable {
    case income, expense
    case transferIn = "transfer_in"
    case transferOut = "transfer_out"
    case debtIn = "debt_in"
    case debtOut = "debt_out"
    case debtRepay = "debt_repay"
    case debtCollect = "debt_collect"

    var isInflow: Bool {
        switch self {
        case .income, .transferIn, .debtIn, .debtCollect: true
        case .expense, .transferOut, .debtOut, .debtRepay: false
        }
    }

    var title: String {
        switch self {
        case .income: "Pemasukan"
        case .expense: "Pengeluaran"
        case .transferIn: "Transfer masuk"
        case .transferOut: "Transfer keluar"
        case .debtIn: "Terima pinjaman"
        case .debtOut: "Beri pinjaman"
        case .debtRepay: "Bayar utang"
        case .debtCollect: "Terima piutang"
        }
    }

    var isTransfer: Bool { self == .transferIn || self == .transferOut }
}

struct Transaction: Decodable, Identifiable {
    let id: String
    let kind: TxKind
    let amount: Decimal
    let occurredAt: Date
    let description: String?
    let merchant: String?
    let accountName: String
    let categoryName: String?

    var title: String {
        [description, merchant, categoryName]
            .compactMap { $0 }
            .first { !$0.isEmpty } ?? kind.title
    }
}

struct TransactionPage: Decodable {
    let rows: [Transaction]
    let total: Int
}

struct Dashboard: Decodable {
    struct CategoryTotal: Decodable {
        let id: String?
        let name: String
        let total: Decimal
    }

    let totalBalance: Decimal
    let income: Decimal
    let expense: Decimal
    let byCategory: [CategoryTotal]
    let recent: [Transaction]
}

struct NetWorth: Decodable {
    let netWorth: Decimal
}

struct BudgetProgress: Decodable {
    struct Item: Decodable, Identifiable {
        let id: String
        let categoryId: String
        let name: String
        let amount: Decimal
        let spent: Decimal
    }

    let totalBudget: Decimal
    let totalSpent: Decimal
    let budgets: [Item]
}

/// Isi POST /entries. `clientRef` membuat pengiriman ulang tidak menggandakan data.
struct EntryRequest: Encodable {
    let clientRef: String
    let kind: String
    let amount: Decimal
    let accountId: String
    let toAccountId: String?
    let categoryId: String?
    let occurredAt: Date
    let description: String?
}

struct BudgetRequest: Encodable {
    let categoryId: String
    let month: String
    let amount: Decimal
}

struct Workspace: Decodable, Identifiable {
    let id: String
    let name: String
    let kind: String

    var title: String { kind == "personal" ? "Pribadi" : name }

    var icon: String {
        switch kind {
        case "shared": "person.2"
        case "business": "briefcase"
        default: "person"
        }
    }
}

struct WorkspaceState: Decodable {
    let active: Workspace
    let list: [Workspace]
}

struct OKResponse: Decodable {}
