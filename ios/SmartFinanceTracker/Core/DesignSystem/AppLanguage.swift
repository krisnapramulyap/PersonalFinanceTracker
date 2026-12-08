import Foundation

/// Seperti web: bahasa awal Indonesia, apa pun bahasa iPhone; Inggris dipilih pengguna.
enum AppLanguage: String, CaseIterable, Identifiable {
    case indonesian = "id", english = "en"

    var id: String { rawValue }
    var title: String { self == .indonesian ? "Bahasa Indonesia" : "English" }

    private static let key = "AppleLanguages"

    /// Bahasa yang sedang dipakai aplikasi.
    static var current: AppLanguage {
        Bundle.main.preferredLocalizations.first?.hasPrefix("en") == true ? .english : .indonesian
    }

    /// Bahasa untuk pembukaan berikutnya.
    static func selected(in defaults: UserDefaults = .standard, domain: String = Bundle.main.bundleIdentifier ?? "") -> AppLanguage {
        let stored = (defaults.persistentDomain(forName: domain)?[key] as? [String])?.first
        return stored?.hasPrefix("en") == true ? .english : .indonesian
    }

    static func select(_ language: AppLanguage, in defaults: UserDefaults = .standard) {
        defaults.set([language.rawValue], forKey: key)
    }

    /// Dipanggil sebelum teks apa pun dimuat; pilihan yang sudah ada (di aplikasi atau Pengaturan iOS) dibiarkan.
    static func applyDefault(in defaults: UserDefaults = .standard, domain: String = Bundle.main.bundleIdentifier ?? "") {
        if defaults.persistentDomain(forName: domain)?[key] == nil { select(.indonesian, in: defaults) }
    }
}
