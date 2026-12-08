import SwiftUI

/// Warna dari Assets.xcassets (terang & gelap). Tampilan tidak menulis nilai warna sendiri.
enum Theme {
    static let accent = Color("AccentColor")
    /// Bidang hijau pekat (kartu saldo, kepala layar masuk) untuk teks putih; sama di mode terang dan gelap.
    static let hero = Color("HeroColor")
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
    private enum Method: String, Identifiable {
        case manual, sentence, receipt
        var id: String { rawValue }
    }

    @State private var method: Method?

    func body(content: Content) -> some View {
        content
            .contentMargins(.bottom, 80, for: .scrollContent)
            .overlay(alignment: .bottomTrailing) {
                Menu {
                    Button { method = .manual } label: { Label("Isi manual", systemImage: "square.and.pencil") }
                    Button { method = .sentence } label: { Label("Ketik atau bicara", systemImage: "mic") }
                    Button { method = .receipt } label: { Label("Pindai struk", systemImage: "doc.viewfinder") }
                } label: {
                    Image(systemName: "plus")
                        .font(.title2.weight(.semibold))
                        .foregroundStyle(Theme.background)
                        .frame(width: 56, height: 56)
                        .background(Theme.accent, in: Circle())
                }
                .menuOrder(.fixed)
                .accessibilityLabel("Tambah transaksi")
                .padding(20)
            }
            .sheet(item: $method) { method in
                switch method {
                case .manual: EntryFormView()
                case .sentence: SmartInputView()
                case .receipt: ReceiptScanView()
                }
            }
    }
}
