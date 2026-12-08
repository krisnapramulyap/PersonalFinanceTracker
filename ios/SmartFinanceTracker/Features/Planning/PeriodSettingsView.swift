import SwiftUI

/// Hanya mengubah cara periode dihitung; transaksi dan anggaran yang ada tidak diubah.
struct PeriodSettingsView: View {
    @Environment(Session.self) private var session
    @State private var isPayday: Bool
    @State private var day: Int
    @State private var rollover: Bool

    init(prefs: PeriodPrefs) {
        _isPayday = State(initialValue: prefs.isPayday)
        _day = State(initialValue: prefs.paydayDay ?? 25)
        _rollover = State(initialValue: prefs.budgetRollover)
    }

    var body: some View {
        PlanForm(title: String(localized: "Periode anggaran"), canSave: true, isRetrySafe: true, save: save) {
            Section {
                Picker("Periode", selection: $isPayday) {
                    Text("Bulan kalender").tag(false)
                    Text("Tanggal gajian").tag(true)
                }
                if isPayday {
                    Picker("Tanggal gajian", selection: $day) {
                        ForEach(1...31, id: \.self) { Text("\($0)").tag($0) }
                    }
                }
            } footer: {
                Text("Di bulan yang lebih pendek dipakai hari terakhirnya. Berlaku juga untuk Ringkasan dan Laporan.")
            }
            Section {
                Toggle("Bawa sisa anggaran", isOn: $rollover)
            } footer: {
                Text("Sisa periode lalu menambah batas periode ini. Kelebihan belanja tidak dibawa.")
            }
        }
    }

    private func save() async throws {
        let _: PeriodPrefs = try await session.call("PUT", "budgets/period", body: PeriodPrefs(
            periodMode: isPayday ? "payday" : "month", paydayDay: isPayday ? day : nil, budgetRollover: rollover))
    }
}
