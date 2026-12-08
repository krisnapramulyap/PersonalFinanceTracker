import Foundation

// MARK: - Target tabungan (alokasi catatan, tidak memindahkan uang)

struct SavingsGoal: Decodable, Identifiable {
    let id: String
    let name: String
    let targetAmount: Decimal
    var targetDate: String? = nil
    var accountName: String? = nil
    let isArchived: Bool
    let savedAmount: Decimal
}

struct SavingsList: Decodable {
    let rows: [SavingsGoal]
}

struct SavingsMove: Decodable, Identifiable {
    let id: String
    let kind: String
    let amount: Decimal
    let occurredAt: Date
}

struct SavingsDetail: Decodable {
    let goal: SavingsGoal
    let moves: [SavingsMove]
}

struct NewGoal: Encodable {
    let name: String
    let targetAmount: Decimal
    let targetDate: String?
    let accountId: String?
}

struct NewSavingsMove: Encodable {
    let kind: String
    let amount: Decimal
    let clientRef: String
}

struct ArchiveChange: Encodable {
    let isArchived: Bool
}

// MARK: - Utang & piutang (hanya menggerakkan kas)

struct Debt: Decodable, Identifiable {
    let id: String
    let direction: String
    let personName: String
    let amount: Decimal
    let paidAmount: Decimal
    let remainingAmount: Decimal
    var dueDate: String? = nil
    var description: String? = nil
    let status: String

    var isPayable: Bool { direction == "payable" }
}

struct DebtList: Decodable {
    let rows: [Debt]
}

struct DebtPayment: Decodable, Identifiable {
    let id: String
    let amount: Decimal
    let paidAt: Date
    var accountName: String? = nil
}

struct DebtDetail: Decodable {
    let debt: Debt
    let payments: [DebtPayment]
}

struct NewDebt: Encodable {
    let direction: String
    let personName: String
    let amount: Decimal
    let accountId: String?
    let occurredAt: Date
    let dueDate: String?
    let description: String?
    let clientRef: String
}

struct NewDebtPayment: Encodable {
    let amount: Decimal
    let accountId: String?
    let paidAt: Date
    let clientRef: String
}

// MARK: - Tagihan & langganan

enum RecurringKind: String {
    case bill = "bills"
    case subscription = "subscriptions"

    var title: String { self == .bill ? String(localized: "Tagihan") : String(localized: "Langganan") }
    var periods: [String] { self == .bill ? ["once", "weekly", "monthly", "yearly"] : ["weekly", "monthly", "yearly"] }

    static func periodTitle(_ value: String) -> String {
        switch value {
        case "once": String(localized: "Sekali")
        case "weekly": String(localized: "Mingguan")
        case "yearly": String(localized: "Tahunan")
        default: String(localized: "Bulanan")
        }
    }
}

struct Recurring: Decodable, Identifiable {
    let id: String
    let name: String
    let amount: Decimal
    var nextDueDate: String? = nil
    var nextPaymentDate: String? = nil
    var frequency: String? = nil
    var period: String? = nil
    var billType: String? = nil
    var accountId: String? = nil
    var categoryId: String? = nil
    var totalInstallments: Int? = nil
    var paidInstallments: Int? = nil
    var remindDaysBefore: Int? = nil
    var autoRecord: Bool? = nil
    let isActive: Bool
    var note: String? = nil

    var nextDate: String { nextDueDate ?? nextPaymentDate ?? "" }
    var repeats: String { frequency ?? period ?? "monthly" }
}

struct RecurringList: Decodable {
    let rows: [Recurring]
}

struct RecurringPayment: Decodable, Identifiable {
    let id: String
    let amount: Decimal
    let occurredAt: Date
    var accountName: String? = nil
}

struct RecurringDetail: Decodable {
    var bill: Recurring? = nil
    var subscription: Recurring? = nil
    let payments: [RecurringPayment]
}

/// Isi tambah/ubah. Isian yang boleh dikosongkan dikirim sebagai null agar benar-benar terhapus.
/// `date` nil berarti tanggal tidak diubah: mengirimnya akan menggeser tanggal jangkar di server.
struct RecurringInput: Encodable {
    let kind: RecurringKind
    let name: String
    let amount: Decimal
    let date: String?
    let repeats: String
    let accountId: String?
    let categoryId: String?
    let totalInstallments: Int?
    let autoRecord: Bool

    struct Key: CodingKey {
        let stringValue: String
        var intValue: Int? { nil }
        init(_ value: String) { stringValue = value }
        init?(stringValue: String) { self.stringValue = stringValue }
        init?(intValue: Int) { nil }
    }

    func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        let isBill = kind == .bill
        try values.encode(name, forKey: Key("name"))
        try values.encode(amount, forKey: Key("amount"))
        try values.encodeIfPresent(date, forKey: Key(isBill ? "nextDueDate" : "nextPaymentDate"))
        try values.encode(repeats, forKey: Key(isBill ? "frequency" : "period"))
        try values.encode(accountId, forKey: Key("accountId"))
        try values.encode(categoryId, forKey: Key("categoryId"))
        if isBill {
            try values.encode(totalInstallments, forKey: Key("totalInstallments"))
        } else {
            try values.encode(autoRecord, forKey: Key("autoRecord"))
        }
    }
}

struct RecurringPay: Encodable {
    let accountId: String
    let amount: Decimal
    let paidAt: Date
    let clientRef: String
}

struct ActiveChange: Encodable {
    let isActive: Bool
}

// MARK: - Laporan & pengingat

struct Report: Decodable {
    struct Totals: Decodable {
        let income: Decimal
        let expense: Decimal
        let net: Decimal
        let avgDailyExpense: Decimal
    }

    struct Slice: Decodable {
        let name: String
        let total: Decimal
        let pct: Double
    }

    struct AccountRow: Decodable, Identifiable {
        let id: String
        let name: String
        let income: Decimal
        let expense: Decimal
        let balance: Decimal
    }

    struct Top: Decodable, Identifiable {
        let id: String
        let occurredAt: Date
        let description: String
        let amount: Decimal
    }

    let totals: Totals
    let expenseByCategory: [Slice]
    let incomeByCategory: [Slice]
    let byAccount: [AccountRow]
    let topExpenses: [Top]
}

enum ReportPeriod: String, CaseIterable, Identifiable {
    case thisMonth, lastMonth, threeMonths, thisYear

    var id: String { rawValue }

    var name: String {
        switch self {
        case .thisMonth: String(localized: "Bulan ini")
        case .lastMonth: String(localized: "Bulan lalu")
        case .threeMonths: String(localized: "3 bulan")
        case .thisYear: String(localized: "Tahun ini")
        }
    }

    func title(payday: Bool) -> String {
        guard payday else { return name }
        switch self {
        case .thisMonth: return String(localized: "Periode gajian ini")
        case .lastMonth: return String(localized: "Periode gajian lalu")
        case .threeMonths, .thisYear: return name
        }
    }

    /// Periode gajian hanya memengaruhi "bulan ini" dan "bulan lalu", sama seperti web.
    @MainActor
    func range(now: Date, prefs: PeriodPrefs) -> (start: Date, end: Date) {
        switch self {
        case .thisMonth: prefs.range(now: now) ?? range(now: now)
        case .lastMonth: prefs.range(now: now, back: 1) ?? range(now: now)
        case .threeMonths, .thisYear: range(now: now)
        }
    }

    /// Rentang [awal, akhir) menurut kalender WIB.
    func range(now: Date, calendar: Calendar = Format.calendar) -> (start: Date, end: Date) {
        let month = calendar.dateInterval(of: .month, for: now)!
        switch self {
        case .thisMonth:
            return (month.start, month.end)
        case .lastMonth:
            return (calendar.date(byAdding: .month, value: -1, to: month.start)!, month.start)
        case .threeMonths:
            return (calendar.date(byAdding: .month, value: -2, to: month.start)!, month.end)
        case .thisYear:
            let year = calendar.dateInterval(of: .year, for: now)!
            return (year.start, year.end)
        }
    }
}

struct Reminder: Decodable, Identifiable {
    let id: String
    let title: String
    let message: String
    let isRead: Bool
}

struct ReminderList: Decodable {
    let items: [Reminder]
    let unread: Int
}

struct ReadChange: Encodable {
    var id: String? = nil
    var all: Bool? = nil
}

struct BudgetCopy: Encodable {
    let from: String
    let to: String
}
