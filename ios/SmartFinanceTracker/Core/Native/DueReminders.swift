import Foundation
import UserNotifications

/// Pengingat jatuh tempo yang dijadwalkan di perangkat (tanpa server push).
/// Tanpa persetujuan "tampilkan rincian", layar kunci tidak memuat nama maupun nominal.
struct DueReminders {
    struct Due: Equatable {
        let id: String
        let kind: String   // "Tagihan", "Langganan", "Utang", "Piutang", "Kartu kredit"
        let name: String
        let day: String    // YYYY-MM-DD
    }

    struct Planned: Equatable {
        let id: String
        let body: String
        let fire: DateComponents
    }

    /// iOS hanya menyimpan 64 notifikasi tertunda per aplikasi.
    static let limit = 60

    /// Jam 09.00 WIB sehari sebelum dan pada hari jatuh tempo; yang sudah lewat tidak dijadwalkan.
    static func plan(_ dues: [Due], now: Date = .now, showsDetails: Bool) -> [Planned] {
        var result: [(Date, Planned)] = []
        for due in dues {
            guard let day = Format.date(isoDay: due.day) else { continue }
            for before in [1, 0] {
                guard let date = Format.calendar.date(byAdding: .day, value: -before, to: day),
                      let fire = Format.calendar.date(bySettingHour: 9, minute: 0, second: 0, of: date),
                      fire > now else { continue }
                var parts = Format.calendar.dateComponents([.year, .month, .day, .hour, .minute], from: fire)
                parts.timeZone = Format.timeZone
                let when = before == 0 ? String(localized: "hari ini") : String(localized: "besok")
                let body = showsDetails ? String(localized: "\(due.kind) \(due.name) jatuh tempo \(when).")
                                        : String(localized: "Ada kewajiban yang jatuh tempo \(when). Buka aplikasi untuk melihatnya.")
                result.append((fire, Planned(id: "due.\(due.id).\(before)", body: body, fire: parts)))
            }
        }
        return Array(result.sorted { ($0.0, $0.1.id) < ($1.0, $1.1.id) }.map(\.1).prefix(limit))
    }

    /// Tanggal jatuh tempo kartu berikutnya (termasuk hari ini). Hari yang melewati akhir bulan jatuh di hari terakhir.
    static func nextCardDue(day: Int, now: Date = .now) -> String? {
        let calendar = Format.calendar
        let today = calendar.startOfDay(for: now)
        for offset in 0...1 {
            guard let month = calendar.date(byAdding: .month, value: offset, to: today),
                  let days = calendar.range(of: .day, in: .month, for: month)?.count else { continue }
            var parts = calendar.dateComponents([.year, .month], from: month)
            parts.day = min(max(day, 1), days)
            if let date = calendar.date(from: parts), date >= today { return Format.isoDay(date) }
        }
        return nil
    }

    static let enabledKey = "reminders.enabled"
    static let detailsKey = "reminders.details"

    static let dailyKey = "reminders.daily"
    static let uncategorizedKey = "reminders.uncategorized"
    static let uncategorizedId = "uncat.review"
    static let dailyId = "daily.record"

    static func cancelAll() {
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }

    /// Hanya pengingat jatuh tempo; pengingat catat harian tidak ikut terhapus.
    static func cancelDue() async {
        let center = UNUserNotificationCenter.current()
        let ids = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("due.") }
        center.removePendingNotificationRequests(withIdentifiers: ids)
    }

    /// Setiap hari pukul 20.00 waktu iPhone. Isinya tidak memuat data keuangan.
    static func dailyRequest() -> UNNotificationRequest {
        let content = UNMutableNotificationContent()
        content.body = String(localized: "Sudah catat transaksi hari ini?")
        content.sound = .default
        return UNNotificationRequest(identifier: dailyId, content: content,
                                     trigger: UNCalendarNotificationTrigger(dateMatching: DateComponents(hour: 20, minute: 0), repeats: true))
    }

    /// Pukul 19.00 WIB berikutnya, hanya bila ada transaksi tanpa kategori. Isinya jumlah saja, tanpa nama atau nominal.
    static func uncategorizedPlan(count: Int, now: Date = .now) -> Planned? {
        guard count > 0,
              let today = Format.calendar.date(bySettingHour: 19, minute: 0, second: 0, of: now),
              let fire = today > now ? today : Format.calendar.date(byAdding: .day, value: 1, to: today) else { return nil }
        var parts = Format.calendar.dateComponents([.year, .month, .day, .hour, .minute], from: fire)
        parts.timeZone = Format.timeZone
        return Planned(id: uncategorizedId, body: String(localized: "Ada \(count) transaksi tanpa kategori. Rapikan agar laporan tepat."), fire: parts)
    }

    /// Dipanggil saat aplikasi aktif. Bila data tidak bisa dimuat, jadwal lama dibiarkan.
    @MainActor
    static func rescheduleUncategorized(_ session: Session, defaults: UserDefaults = .standard) async {
        guard defaults.bool(forKey: uncategorizedKey), session.isSignedIn,
              let page: TransactionPage = try? await session.call("GET", "transactions", query: ["uncategorized": "1", "limit": "1"]) else { return }
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [uncategorizedId])
        guard let item = uncategorizedPlan(count: page.total) else { return }
        let content = UNMutableNotificationContent()
        content.title = String(localized: "Rapikan kategori")
        content.body = item.body
        content.sound = .default
        try? await center.add(UNNotificationRequest(identifier: item.id, content: content,
                                                    trigger: UNCalendarNotificationTrigger(dateMatching: item.fire, repeats: false)))
    }

    /// Menjadwalkan ulang dari data server. Bila data tidak bisa dimuat, jadwal lama dibiarkan.
    @MainActor
    static func reschedule(_ session: Session, defaults: UserDefaults = .standard) async {
        guard defaults.bool(forKey: enabledKey), session.isSignedIn else { return }
        guard let dues = try? await load(session) else { return }
        let center = UNUserNotificationCenter.current()
        await cancelDue()
        for item in plan(dues, showsDetails: defaults.bool(forKey: detailsKey)) {
            let content = UNMutableNotificationContent()
            content.title = String(localized: "Jatuh tempo")
            content.body = item.body
            content.sound = .default
            try? await center.add(UNNotificationRequest(
                identifier: item.id, content: content,
                trigger: UNCalendarNotificationTrigger(dateMatching: item.fire, repeats: false)))
        }
    }

    @MainActor
    static func load(_ session: Session) async throws -> [Due] {
        var dues: [Due] = []
        for (path, kind) in [("bills", String(localized: "Tagihan")), ("subscriptions", String(localized: "Langganan"))] {
            let list: RecurringList = try await session.call("GET", path)
            dues += list.rows.filter(\.isActive).map { Due(id: $0.id, kind: kind, name: $0.name, day: String($0.nextDate.prefix(10))) }
        }
        let debts: DebtList = try await session.call("GET", "debts")
        dues += debts.rows.filter { $0.remainingAmount > 0 }.compactMap { debt in
            debt.dueDate.map { Due(id: debt.id, kind: debt.isPayable ? String(localized: "Utang") : String(localized: "Piutang"), name: debt.personName, day: String($0.prefix(10))) }
        }
        let reference: ReferenceData = try await session.call("GET", "ref")
        for account in reference.accounts where account.type == "credit" && account.active && account.balance < 0 {
            let response: CardResponse = try await session.call("GET", "accounts/\(account.id)/card")
            if let day = response.card?.dueDay, let next = nextCardDue(day: day) {
                dues.append(Due(id: account.id, kind: String(localized: "Kartu kredit"), name: account.name, day: next))
            }
        }
        return dues
    }
}
