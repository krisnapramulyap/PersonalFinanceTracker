import SwiftUI

enum Format {
    static let timeZone = TimeZone(identifier: "Asia/Jakarta")!
    /// Angka dan Rupiah selalu ditulis gaya Indonesia.
    static let locale = Locale(identifier: "id_ID")
    /// Nama bulan dan hari mengikuti bahasa aplikasi.
    static var dateLocale: Locale { AppLanguage.current == .english ? Locale(identifier: "en_ID") : locale }

    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        return calendar
    }

    /// Nominal untuk ditampilkan; disamarkan bila pengguna memilih sembunyikan saldo.
    static func money(_ value: Decimal) -> String {
        money(value, hidden: Privacy.shared.hidesAmounts)
    }

    static func money(_ value: Decimal, hidden: Bool) -> String {
        hidden ? "Rp ••••" : value.formatted(.currency(code: "IDR").locale(locale).precision(.fractionLength(0...2)))
    }

    /// "YYYY-MM-DD" menurut zona waktu server (WIB).
    static func isoDay(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// Kebalikan isoDay (tengah hari WIB agar tidak bergeser tanggal).
    static func date(isoDay: String) -> Date? {
        let parts = isoDay.prefix(10).split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
    }

    static func day(isoDay: String) -> String {
        date(isoDay: isoDay).map(day) ?? isoDay
    }

    static func day(_ date: Date) -> String {
        var style = Date.FormatStyle(date: .abbreviated, time: .omitted).locale(dateLocale)
        style.timeZone = timeZone
        return date.formatted(style)
    }

    /// "YYYY-MM" menurut zona waktu Jakarta.
    static func month(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month], from: date)
        return String(format: "%04d-%02d", parts.year!, parts.month!)
    }
}

struct ErrorRow: View {
    let message: String
    let retry: () async -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(message, systemImage: "exclamationmark.triangle")
                .foregroundStyle(Theme.negative)
            Button("Coba lagi") { Task { await retry() } }
        }
    }
}

/// Judul di kiri, nominal di kanan. Pada ukuran teks aksesibilitas keduanya ditumpuk,
/// dan nominal tidak pernah dipecah di tengah angka.
struct AmountRow<Title: View, Amount: View>: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @ViewBuilder let title: Title
    @ViewBuilder let amount: Amount

    var body: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
            : AnyLayout(HStackLayout())
        layout {
            title
            if !typeSize.isAccessibilitySize { Spacer() }
            amount
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.5)
        }
    }
}

struct TransactionRow: View {
    let transaction: Transaction

    @Environment(\.dynamicTypeSize) private var typeSize

    private var color: Color {
        if transaction.kind.isTransfer { return Theme.transfer }
        return transaction.kind.isInflow ? Theme.positive : Theme.negative
    }

    var body: some View {
        HStack {
            Image(systemName: transaction.kind.isInflow ? "arrow.down.left" : "arrow.up.right")
                .foregroundStyle(color)
                .accessibilityLabel(transaction.kind.title)
            AmountRow {
                VStack(alignment: .leading) {
                    Text(transaction.title).lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
                    Text("\(Format.day(transaction.occurredAt)) · \(transaction.accountName)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            } amount: {
                Text((transaction.kind.isInflow ? "+" : "−") + Format.money(transaction.amount))
                    .foregroundStyle(color)
            }
        }
    }
}
