import SwiftUI

/// Teks nominal dalam format Indonesia: titik tidak diketik, koma untuk pecahan (maksimal 2 angka).
enum MoneyText {
    static func clean(_ text: String, decimals: Int = 2) -> String {
        let parts = text.filter { "0123456789,".contains($0) }.split(separator: ",", omittingEmptySubsequences: false)
        let whole = String(parts.first?.prefix(12) ?? "")
        return parts.count > 1 ? whole + "," + String(parts[1].prefix(decimals)) : whole
    }

    static func parse(_ text: String) -> Decimal? {
        guard !text.isEmpty else { return nil }
        return Decimal(string: text.replacingOccurrences(of: ",", with: "."), locale: Locale(identifier: "en_US_POSIX"))
    }

    static func string(_ value: Decimal, decimals: Int = 2) -> String {
        value.formatted(.number.grouping(.never).precision(.fractionLength(0...decimals)).locale(Format.locale))
    }
}

struct MoneyField: View {
    let title: String
    @Binding var text: String
    /// Unit investasi memakai 8 desimal, harga per unit 4.
    var decimals = 2

    var body: some View {
        TextField(title, text: $text)
            .keyboardType(.decimalPad)
            .monospacedDigit()
            .onChange(of: text) {
                let cleaned = MoneyText.clean(text, decimals: decimals)
                if cleaned != text { text = cleaned }
            }
    }
}
