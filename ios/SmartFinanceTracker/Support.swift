import SwiftUI

enum Format {
    static let timeZone = TimeZone(identifier: "Asia/Jakarta")!
    static let locale = Locale(identifier: "id_ID")

    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        return calendar
    }

    static func money(_ value: Decimal) -> String {
        value.formatted(.currency(code: "IDR").locale(locale).precision(.fractionLength(0...2)))
    }

    static func day(_ date: Date) -> String {
        var style = Date.FormatStyle(date: .abbreviated, time: .omitted).locale(locale)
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
                .foregroundStyle(Color("ExpenseColor"))
            Button("Coba lagi") { Task { await retry() } }
        }
    }
}

struct TransactionRow: View {
    let transaction: Transaction

    private var color: Color {
        if transaction.kind.isTransfer { return Color("TransferColor") }
        return Color(transaction.kind.isInflow ? "IncomeColor" : "ExpenseColor")
    }

    var body: some View {
        HStack {
            Image(systemName: transaction.kind.isInflow ? "arrow.down.left" : "arrow.up.right")
                .foregroundStyle(color)
                .accessibilityLabel(transaction.kind.title)
            VStack(alignment: .leading) {
                Text(transaction.title).lineLimit(1)
                Text("\(Format.day(transaction.occurredAt)) · \(transaction.accountName)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Text((transaction.kind.isInflow ? "+" : "−") + Format.money(transaction.amount))
                .monospacedDigit()
                .foregroundStyle(color)
        }
    }
}
