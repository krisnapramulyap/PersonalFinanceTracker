import Foundation

/// Pocket = pembagian dana yang sudah ada di satu rekening, bukan aset tambahan.
struct Pocket: Codable, Identifiable, Hashable {
    let id: String
    let accountId: String
    let name: String
    var icon: String? = nil
    var color: String? = nil
    var targetAmount: Decimal? = nil
    let balance: Decimal
}

struct PocketList: Decodable {
    let pockets: [Pocket]
}

struct PocketMovement: Decodable, Identifiable {
    let id: String
    let movementType: String
    let amount: Decimal
    let description: String?
    let createdAt: Date
    var txDescription: String? = nil

    var title: String {
        switch movementType {
        case "allocate": description == "auto:schedule" ? String(localized: "Alokasi otomatis") : String(localized: "Alokasi masuk")
        case "deallocate": String(localized: "Alokasi dikurangi")
        case "transfer_in": String(localized: "Pindahan masuk")
        case "transfer_out": String(localized: "Pindah keluar")
        case "spend": String(localized: "Belanja")
        case "refund": String(localized: "Dikembalikan")
        case "reserve": String(localized: "Disisihkan untuk kartu")
        case "unreserve": String(localized: "Penyisihan dilepas")
        default: String(localized: "Penyesuaian")
        }
    }
}

struct PocketDetail: Decodable {
    let pocket: Pocket
    let movements: [PocketMovement]
}

struct NewPocket: Encodable {
    let accountId: String
    let name: String
    let targetAmount: Decimal?
    let initialAmount: Decimal
}

/// Target selalu dikirim (null = hapus target).
struct PocketChange: Encodable {
    let name: String
    let targetAmount: Decimal?

    enum CodingKeys: String, CodingKey { case name, targetAmount }

    func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(name, forKey: .name)
        try values.encode(targetAmount, forKey: .targetAmount)
    }
}

struct PocketAdjustment: Encodable {
    let direction: String
    let amount: Decimal
}

struct PocketMove: Encodable {
    let fromPocketId: String
    let toPocketId: String
    let amount: Decimal
}

struct DeletedPocket: Decodable {
    let result: String
}

struct PocketSchedule: Decodable, Identifiable {
    let id: String
    let pocketId: String
    let amount: Decimal
    let period: String
    let nextRunDate: String
    let isActive: Bool
    var lastStatus: String? = nil
}

struct ScheduleList: Decodable {
    let schedules: [PocketSchedule]
}

struct NewSchedule: Encodable {
    let pocketId: String
    let amount: Decimal
    let period: String
    let startDate: String
    let onShort: String
}

struct ScheduleToggle: Encodable {
    let isActive: Bool
}

// MARK: - Metode alokasi pengeluaran

enum AllocMethod {
    static let all = ["direct", "manual", "unallocated"]

    static func title(_ method: String) -> String {
        switch method {
        case "direct": String(localized: "Langsung dari Pocket")
        case "unallocated": String(localized: "Gunakan saldo belum dialokasikan")
        default: String(localized: "Atur alokasi manual")
        }
    }
}

struct AllocationDraft: Equatable {
    var method = "manual"
    var pocketId = ""
    var overdraw = false

    /// Alasan belum boleh disimpan (aturan yang sama dengan server).
    func problem(amount: Decimal, unallocated: Decimal, pockets: [Pocket]) -> String? {
        switch method {
        case "direct":
            guard let pocket = pockets.first(where: { $0.id == pocketId }) else { return String(localized: "Pilih Pocket sumber.") }
            return pocket.balance < amount ? String(localized: "Saldo Pocket tidak cukup (sisa \(Format.money(pocket.balance))).") : nil
        case "unallocated":
            return amount > max(unallocated, 0) && !overdraw
                ? String(localized: "Saldo belum dialokasikan hanya \(Format.money(max(unallocated, 0))).") : nil
        default:
            return nil
        }
    }
}

// MARK: - Kartu kredit

/// Penyisihan BUKAN pembayaran: saldo rekening dan utang kartu tidak berubah.
struct ReserveLine: Codable, Equatable {
    let sourceAccountId: String
    let sourcePocketId: String?
    let amount: Decimal
}

struct NewReservation: Encodable {
    let creditAccountId: String
    let sourceAccountId: String
    let sourcePocketId: String?
    let amount: Decimal
}

struct Reservation: Decodable, Identifiable {
    let id: String
    let sourceAccountId: String
    let sourceAccountName: String
    var sourcePocketName: String? = nil
    let amount: Decimal
    var txDescription: String? = nil

    var source: String { sourcePocketName.map { "\(sourceAccountName) · \($0)" } ?? sourceAccountName }
}

struct ReservationList: Decodable {
    let reservations: [Reservation]
}

struct CardInfo: Codable {
    var creditLimit: Decimal? = nil
    var statementDay: Int? = nil
    var dueDay: Int? = nil
    var annualFee: Decimal? = nil
    var interestRatePct: Decimal? = nil
    var status: String? = nil
    var note: String? = nil
}

struct CardResponse: Decodable {
    let card: CardInfo?
}

struct CardFunding: Equatable {
    let outstanding: Decimal
    let reserved: Decimal
    let uncovered: Decimal

    init(balance: Decimal, reserved: Decimal) {
        outstanding = max(0, -balance)
        self.reserved = max(0, reserved)
        uncovered = max(0, outstanding - self.reserved)
    }
}

enum CardCycle {
    /// Tanggal berikutnya (termasuk hari ini) dengan hari-dalam-bulan `day`; bulan pendek memakai hari terakhirnya.
    static func nextDate(day: Int, from today: Date, calendar: Calendar = Format.calendar) -> Date? {
        let start = calendar.startOfDay(for: today)
        for offset in 0...1 {
            guard let month = calendar.date(byAdding: .month, value: offset, to: start),
                  let length = calendar.range(of: .day, in: .month, for: month)?.count else { return nil }
            var parts = calendar.dateComponents([.year, .month], from: month)
            parts.day = min(day, length)
            if let date = calendar.date(from: parts), date >= start { return date }
        }
        return nil
    }
}
