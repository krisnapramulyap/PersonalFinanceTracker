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
        return kind == "web" ? String(localized: "Peramban web") : String(localized: "Perangkat")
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
    var initialBalance: Decimal? = nil
    var isActive: Bool? = nil
    var reservedTotal: Decimal? = nil
    var overallocated: Decimal? = nil
    var defaultAllocMethod: String? = nil

    var active: Bool { isActive ?? true }

    static let types = ["bank", "cash", "ewallet", "savings", "credit", "investment", "other"]

    /// Uang yang bisa langsung dipakai: tanpa kartu kredit dan rekening investasi.
    var isLiquid: Bool { type != "credit" && type != "investment" }

    var typeTitle: String {
        Self.title(of: type)
    }

    static func title(of type: String) -> String {
        switch type {
        case "cash": String(localized: "Tunai")
        case "bank": String(localized: "Bank")
        case "ewallet": String(localized: "Dompet digital")
        case "savings": String(localized: "Tabungan")
        case "credit": String(localized: "Kartu kredit")
        case "investment": String(localized: "Investasi")
        default: String(localized: "Lainnya")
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
    var icon: String? = nil
    var color: String? = nil
    var defaultKey: String? = nil
    var parentId: String? = nil
}

/// Subkategori hanya satu tingkat (ditegakkan server). Daftar disusun induk lalu anak-anaknya.
extension Array where Element == Category {
    var arranged: [Category] {
        let known = Set(map(\.id))
        let top = filter { $0.parentId.map(known.contains) != true }
        return top.flatMap { parent in [parent] + filter { $0.parentId == parent.id } }
    }

    func label(_ category: Category) -> String {
        guard let parent = first(where: { $0.id == category.parentId }) else { return category.name }
        return "\(parent.name) › \(category.name)"
    }
}

struct ReferenceData: Decodable {
    let accounts: [Account]
    let categories: [Category]
    var pockets: [Pocket]? = nil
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
        case .income: String(localized: "Pemasukan")
        case .expense: String(localized: "Pengeluaran")
        case .transferIn: String(localized: "Transfer masuk")
        case .transferOut: String(localized: "Transfer keluar")
        case .debtIn: String(localized: "Terima pinjaman")
        case .debtOut: String(localized: "Beri pinjaman")
        case .debtRepay: String(localized: "Bayar utang")
        case .debtCollect: String(localized: "Terima piutang")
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
    // Hanya ada pada GET /transactions (bukan ringkasan dasbor).
    var accountId: String? = nil
    var categoryId: String? = nil
    var note: String? = nil
    var paymentMethod: String? = nil
    var billId: String? = nil
    var subscriptionId: String? = nil

    var isRefund: Bool { kind == .income && categoryId == nil && description?.hasPrefix("Refund:") == true }

    /// Hanya pemasukan/pengeluaran biasa yang boleh diubah dari sini (sama dengan aturan server).
    var isEditable: Bool {
        (kind == .income || kind == .expense) && billId == nil && subscriptionId == nil && !isRefund && accountId != nil
    }

    var isDebt: Bool { [.debtIn, .debtOut, .debtRepay, .debtCollect].contains(kind) }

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
    struct Assets: Decodable {
        let accounts: Decimal
        let investments: Decimal?
        let receivables: Decimal
        let total: Decimal
    }

    struct Liabilities: Decodable {
        let creditCards: Decimal
        let borrowed: Decimal
        let total: Decimal
    }

    let netWorth: Decimal
    var assets: Assets? = nil
    var liabilities: Liabilities? = nil
}

struct BudgetProgress: Decodable {
    struct Item: Decodable, Identifiable {
        let id: String
        let categoryId: String
        let name: String
        let amount: Decimal
        let spent: Decimal
        /// Sisa periode lalu yang dibawa (rollover); `limit` = anggaran + bawaan.
        var carry: Decimal? = nil
        var limit: Decimal? = nil

        var ceiling: Decimal { limit ?? amount }
    }

    struct Period: Decodable {
        let mode: String
        let start: String
        let end: String
    }

    struct Daily: Decodable {
        let perDay: Decimal
        let days: Int
    }

    var period: Period? = nil
    var daily: Daily? = nil
    let totalBudget: Decimal
    let totalSpent: Decimal
    let budgets: [Item]
}

/// Isi POST /entries. `clientRef` membuat pengiriman ulang tidak menggandakan data.
struct EntryRequest: Codable, Equatable {
    let clientRef: String
    let kind: String
    let amount: Decimal
    let accountId: String
    let toAccountId: String?
    let categoryId: String?
    let occurredAt: Date
    let description: String?
    var fee: Decimal? = nil
    var allocMethod: String? = nil
    var allocPocketId: String? = nil
    var allocOverdraw: Bool? = nil
    var reserve: [ReserveLine]? = nil
    var destPocketId: String? = nil
    var useReservationIds: [String]? = nil
    var personName: String? = nil
    var source: String? = nil
    var merchant: String? = nil
    var items: [ReceiptItem]? = nil
    var paymentMethod: String? = nil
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
    var role: String? = nil
    var permissions: [String: String]? = nil
    var ownerName: String? = nil
    /// Berasal dari akun gabungan lama; anggotanya diatur di web.
    var legacy: Bool? = nil

    var title: String { kind == "personal" ? String(localized: "Pribadi") : name }
    var isOwner: Bool { role == "owner" }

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
    var invitations: [Invitation]? = nil
}

struct Invitation: Decodable, Identifiable {
    let workspaceId: String
    let workspaceName: String
    let ownerName: String

    var id: String { workspaceId }
}

struct Member: Decodable, Identifiable {
    let memberId: String
    let name: String
    /// Hanya pemilik ruang yang menerima email anggota.
    let email: String?
    let role: String
    let status: String
    let permissions: [String: String]
    let isMe: Bool

    var id: String { memberId }
}

struct MemberList: Decodable {
    let members: [Member]
}

/// Bagian yang bisa dibatasi per anggota; sama dengan `AREAS` di server.
enum PermissionArea: String, CaseIterable, Identifiable {
    case transactions, accounts, budgets, bills, debts, savings, categories

    var id: String { rawValue }

    var title: String {
        switch self {
        case .transactions: String(localized: "Transaksi")
        case .accounts: String(localized: "Rekening, Pocket, investasi")
        case .budgets: String(localized: "Anggaran")
        case .bills: String(localized: "Tagihan & langganan")
        case .debts: String(localized: "Utang & piutang")
        case .savings: String(localized: "Tabungan")
        case .categories: String(localized: "Kategori")
        }
    }
}

struct OKResponse: Decodable {}

struct TransactionVersion: Decodable {
    struct Server: Decodable {
        let amount: Decimal
        let occurredAt: Date
        let description: String?
    }

    let version: String
    let server: Server
}

/// PATCH /transactions/{id} mengganti seluruh isian: catatan dan metode bayar yang lama wajib ikut dikirim.
struct TransactionUpdate: Encodable {
    let accountId: String
    let categoryId: String
    let amount: Decimal
    let occurredAt: Date
    let description: String?
    let note: String?
    let paymentMethod: String?
    let ifVersion: String
}

struct Refund: Decodable, Identifiable {
    let id: String
    let amount: Decimal
    let occurredAt: Date
    let accountName: String
}

struct RefundList: Decodable {
    let refunds: [Refund]
    let refunded: Decimal
    let remaining: Decimal
}

struct RefundRequest: Encodable {
    let amount: Decimal
    let accountId: String
    let occurredAt: Date
    let note: String?
    let clientRef: String
}

struct Attachment: Decodable, Identifiable {
    let id: String
    let fileName: String?
    let mimeType: String
}

struct AttachmentList: Decodable {
    let files: [Attachment]
}

struct AccountDetail: Decodable {
    let account: Account
}

struct NewAccount: Encodable {
    let name: String
    let type: String
    let initialBalance: Decimal
}

/// PATCH /accounts/{id}: hanya field yang diisi yang diubah.
struct AccountChange: Encodable {
    var name: String? = nil
    var type: String? = nil
    var initialBalance: Decimal? = nil
    var isActive: Bool? = nil
    var defaultAllocMethod: String? = nil
}

struct NewCategory: Encodable {
    let name: String
    let kind: String
    var parentId: String? = nil
}

/// PATCH /categories/{id} mewajibkan nama, ikon, dan warna.
struct CategoryChange: Encodable {
    let name: String
    let icon: String
    let color: String
    /// nil = induk tidak diubah; `.some(nil)` = jadikan kategori tingkat atas (server membedakan keduanya).
    var parent: String?? = nil

    private enum CodingKeys: String, CodingKey { case name, icon, color, parentId }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(name, forKey: .name)
        try container.encode(icon, forKey: .icon)
        try container.encode(color, forKey: .color)
        if let parent { try container.encode(parent, forKey: .parentId) }
    }
}

/// Catatan perubahan saldo awal; bukan pemasukan atau pengeluaran.
struct AccountAdjustment: Decodable, Identifiable {
    let id: String
    let diff: Decimal
    let createdAt: Date
}

struct AccountAdjustmentList: Decodable {
    let adjustments: [AccountAdjustment]
}

struct CategoryUsage: Decodable {
    let count: Int
}

/// Penyamaan saldo dengan saldo sebenarnya: selisihnya menjadi koreksi saldo awal,
/// bukan pemasukan/pengeluaran (aturan yang sama dengan web, src/lib/adjust.ts).
struct BalanceAdjustment: Equatable {
    let difference: Decimal
    let newInitialBalance: Decimal

    init(balance: Decimal, initialBalance: Decimal, actual: Decimal) {
        difference = actual - balance
        newInitialBalance = initialBalance + difference
    }
}
