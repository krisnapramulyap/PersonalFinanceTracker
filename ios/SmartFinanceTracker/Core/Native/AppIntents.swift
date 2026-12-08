import AppIntents
import Observation

enum AppAction: String, Identifiable {
    case expense, income, sentence, receipt, dashboard
    var id: String { rawValue }
}

/// Permintaan dari Pintasan/Siri yang menunggu dibuka. Kunci aplikasi tetap menutupi layarnya.
@MainActor
@Observable
final class AppRouter {
    static let shared = AppRouter()
    var pending: AppAction?
}

struct AddExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Tambah pengeluaran"
    static var openAppWhenRun = true

    @MainActor func perform() async throws -> some IntentResult {
        AppRouter.shared.pending = .expense
        return .result()
    }
}

struct AddIncomeIntent: AppIntent {
    static var title: LocalizedStringResource = "Tambah pemasukan"
    static var openAppWhenRun = true

    @MainActor func perform() async throws -> some IntentResult {
        AppRouter.shared.pending = .income
        return .result()
    }
}

struct RecordSentenceIntent: AppIntent {
    static var title: LocalizedStringResource = "Catat transaksi"
    static var openAppWhenRun = true

    @MainActor func perform() async throws -> some IntentResult {
        AppRouter.shared.pending = .sentence
        return .result()
    }
}

struct ScanReceiptIntent: AppIntent {
    static var title: LocalizedStringResource = "Pindai struk"
    static var openAppWhenRun = true

    @MainActor func perform() async throws -> some IntentResult {
        AppRouter.shared.pending = .receipt
        return .result()
    }
}

struct OpenDashboardIntent: AppIntent {
    static var title: LocalizedStringResource = "Buka ringkasan"
    static var openAppWhenRun = true

    @MainActor func perform() async throws -> some IntentResult {
        AppRouter.shared.pending = .dashboard
        return .result()
    }
}

struct FinanceShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AddExpenseIntent(), phrases: ["Tambah pengeluaran di \(.applicationName)"],
                    shortTitle: "Tambah pengeluaran", systemImageName: "minus.circle")
        AppShortcut(intent: AddIncomeIntent(), phrases: ["Tambah pemasukan di \(.applicationName)"],
                    shortTitle: "Tambah pemasukan", systemImageName: "plus.circle")
        AppShortcut(intent: RecordSentenceIntent(), phrases: ["Catat transaksi di \(.applicationName)"],
                    shortTitle: "Catat transaksi", systemImageName: "mic")
        AppShortcut(intent: ScanReceiptIntent(), phrases: ["Pindai struk di \(.applicationName)"],
                    shortTitle: "Pindai struk", systemImageName: "doc.viewfinder")
        AppShortcut(intent: OpenDashboardIntent(), phrases: ["Buka ringkasan \(.applicationName)"],
                    shortTitle: "Buka ringkasan", systemImageName: "house")
    }
}
