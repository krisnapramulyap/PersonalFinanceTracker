import SwiftUI

/// Baris nominal yang membuka papan angka berkalkulator.
struct AmountEntryRow: View {
    let title: String
    @Binding var amount: Decimal?
    @State private var isOpen = false

    var body: some View {
        Button { isOpen = true } label: {
            LabeledContent(title) {
                Text(amount.map(Format.money) ?? String(localized: "Isi"))
                    .monospacedDigit()
                    .foregroundStyle(amount == nil ? Theme.textSecondary : Color.primary)
            }
        }
        .foregroundStyle(Color.primary)
        .sheet(isPresented: $isOpen) { AmountPad(title: title, amount: $amount) }
    }
}

struct AmountPad: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    @Binding var amount: Decimal?
    @State private var calculator: AmountCalculator

    init(title: String, amount: Binding<Decimal?>) {
        self.title = title
        _amount = amount
        _calculator = State(initialValue: AmountCalculator(amount.wrappedValue))
    }

    private static let rows = [["C", "÷", "×", "⌫"], ["7", "8", "9", "−"], ["4", "5", "6", "+"], ["1", "2", "3", "="]]

    var body: some View {
        VStack(spacing: 10) {
            Text(title).font(.headline)
            Text("Rp \(calculator.display)")
                .font(.largeTitle.weight(.semibold))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .accessibilityIdentifier("amount-display")
            ForEach(Self.rows, id: \.self) { row in
                HStack(spacing: 10) { ForEach(row, id: \.self) { key($0) } }
            }
            HStack(spacing: 10) {
                key("0")
                key("00")
                key("000")
                Button {
                    amount = calculator.result
                    dismiss()
                } label: {
                    Text("OK").font(.title3.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 52)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(Theme.background)
                }
                .disabled(!calculator.tokens.isEmpty && calculator.result == nil)
            }
        }
        .padding(16)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(Theme.background)
        .presentationDetents([.height(470)])
        .presentationDragIndicator(.visible)
    }

    private func key(_ label: String) -> some View {
        Button { calculator.press(label) } label: {
            Text(label).font(.title3).frame(maxWidth: .infinity, minHeight: 52)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12))
        }
        .foregroundStyle(Color.primary)
        .accessibilityLabel(label == "⌫" ? String(localized: "Hapus angka terakhir") : label)
    }
}

/// "Dimiliki sejak": pilihan cepat dan kalender.
struct SinceRow: View {
    let title: String
    @Binding var date: Date
    @State private var isOpen = false

    var body: some View {
        Button { isOpen = true } label: {
            LabeledContent(title) {
                Text(Format.calendar.isDateInToday(date) ? String(localized: "Hari ini") : Format.day(date))
                    .foregroundStyle(Color.primary)
            }
        }
        .foregroundStyle(Color.primary)
        .sheet(isPresented: $isOpen) { SinceSheet(title: title, date: $date) }
    }
}

private struct SinceSheet: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    @Binding var date: Date

    private var shortcuts: [(String, Int)] {
        [(String(localized: "Hari ini"), 0), (String(localized: "3 bulan lalu"), -3),
         (String(localized: "6 bulan lalu"), -6), (String(localized: "1 tahun lalu"), -12)]
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            ForEach(shortcuts, id: \.1) { label, months in
                                Button(label) { date = InvestmentMath.maturity(from: .now, months: months) }
                                    .buttonStyle(.bordered)
                            }
                        }
                    }
                    DatePicker(title, selection: $date, in: ...Date.now, displayedComponents: .date)
                        .datePickerStyle(.graphical)
                        .environment(\.timeZone, Format.timeZone)
                }
                .padding()
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Selesai") { dismiss() } }
            }
        }
    }
}
