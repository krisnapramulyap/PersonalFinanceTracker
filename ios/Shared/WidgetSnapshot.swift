import Foundation
import WidgetKit

/// Angka yang boleh dilihat widget: teks yang sudah diformat dari jawaban server, tanpa data transaksi.
/// Hanya ada bila pengguna mengaktifkannya dan tidak sedang menyembunyikan saldo.
struct WidgetSnapshot: Codable, Equatable {
    let balance: String
    let expense: String
    let space: String
    let updatedAt: Date
    /// Akhir periode gajian (eksklusif); nil berarti bulan kalender.
    var periodEnd: Date? = nil

    /// Pengeluaran periode lalu tidak boleh tampil sebagai periode berjalan.
    func isCurrentPeriod(now: Date = Date(), calendar: Calendar = .current) -> Bool {
        if let periodEnd { return now < periodEnd }
        return calendar.isDate(updatedAt, equalTo: now, toGranularity: .month)
    }
}

struct WidgetStore {
    static let optInKey = "widget.showsAmounts"
    static let kind = "Summary"
    private static let key = "widget.snapshot"

    let defaults: UserDefaults
    var reload: () -> Void = { WidgetCenter.shared.reloadTimelines(ofKind: WidgetStore.kind) }

    static var shared: WidgetStore? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String,
              let defaults = UserDefaults(suiteName: group) else { return nil }
        return WidgetStore(defaults: defaults)
    }

    var snapshot: WidgetSnapshot? {
        defaults.data(forKey: Self.key).flatMap { try? JSONDecoder().decode(WidgetSnapshot.self, from: $0) }
    }

    func publish(_ snapshot: WidgetSnapshot, allowed: Bool) {
        guard allowed, let data = try? JSONEncoder().encode(snapshot) else { return clear() }
        defaults.set(data, forKey: Self.key)
        reload()
    }

    func clear() {
        guard defaults.data(forKey: Self.key) != nil else { return }
        defaults.removeObject(forKey: Self.key)
        reload()
    }
}
