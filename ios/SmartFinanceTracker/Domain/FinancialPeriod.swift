import Foundation

/// Batas inklusif "YYYY-MM-DD"; `nextStart` = hari sesudah `end`. Dihitung oleh aturan web (SmartInput.js).
struct FinancialPeriod: Decodable, Equatable {
    let start: String
    let end: String
    let nextStart: String
}

/// Preferensi periode anggaran milik akun (GET/PUT /budgets/period).
struct PeriodPrefs: Codable, Equatable {
    var periodMode = "month"
    var paydayDay: Int? = nil
    var budgetRollover = false

    var isPayday: Bool { periodMode == "payday" && paydayDay != nil }

    /// Gagal dimuat berarti bulan kalender, sama seperti web.
    @MainActor
    static func load(_ session: Session) async -> PeriodPrefs {
        (try? await session.call("GET", "budgets/period")) ?? PeriodPrefs()
    }

    /// Rentang [awal, akhir) periode gajian, tengah malam WIB; nil bila memakai bulan kalender.
    @MainActor
    func range(now: Date, back: Int = 0) -> (start: Date, end: Date)? {
        guard periodMode == "payday", let paydayDay,
              let period = SmartParser.shared.paydayPeriod(today: Format.isoDay(now), payday: paydayDay, back: back),
              let start = Format.date(isoDay: period.start), let end = Format.date(isoDay: period.nextStart)
        else { return nil }
        return (Format.calendar.startOfDay(for: start), Format.calendar.startOfDay(for: end))
    }

    /// "25 Nov – 24 Des" untuk rentang [awal, akhir).
    static func text(_ range: (start: Date, end: Date)) -> String {
        let last = Format.calendar.date(byAdding: .day, value: -1, to: range.end) ?? range.end
        return "\(Format.day(range.start)) – \(Format.day(last))"
    }

    /// Label bulan anggaran yang sedang berjalan: bulan tempat periode dimulai (sama dengan server).
    @MainActor
    func currentMonth(now: Date) -> Date {
        range(now: now)?.start ?? now
    }
}
