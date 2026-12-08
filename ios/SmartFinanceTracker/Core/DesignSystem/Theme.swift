import SwiftUI

/// Warna dari Assets.xcassets (terang & gelap). Tampilan tidak menulis nilai warna sendiri.
enum Theme {
    static let accent = Color("AccentColor")
    static let background = Color("BackgroundColor")
    static let surface = Color("SurfaceColor")
    static let textSecondary = Color("TextSecondaryColor")
    static let muted = Color("MutedColor")
    static let positive = Color("IncomeColor")
    static let negative = Color("ExpenseColor")
    static let warning = Color("WarningColor")
    static let transfer = Color("TransferColor")
}

extension View {
    /// Latar layar untuk List dan Form.
    func screenStyle() -> some View {
        scrollContentBackground(.hidden).background(Theme.background)
    }

    /// Tombol tambah cepat di kanan bawah, di atas tab bar.
    func quickAdd() -> some View { modifier(QuickAdd()) }
}

private struct QuickAdd: ViewModifier {
    @State private var isAdding = false

    func body(content: Content) -> some View {
        content
            .contentMargins(.bottom, 80, for: .scrollContent)
            .overlay(alignment: .bottomTrailing) {
                Button { isAdding = true } label: {
                    Image(systemName: "plus")
                        .font(.title2.weight(.semibold))
                        .foregroundStyle(Theme.background)
                        .frame(width: 56, height: 56)
                        .background(Theme.accent, in: Circle())
                }
                .accessibilityLabel("Tambah transaksi")
                .padding(20)
            }
            .sheet(isPresented: $isAdding) { EntryFormView() }
    }
}
