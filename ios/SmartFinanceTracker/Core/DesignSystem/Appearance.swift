import Observation
import SwiftUI

/// Pilihan terang/gelap; default mengikuti iPhone.
enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark

    static let key = "appearance"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .system: String(localized: "Ikuti iPhone")
        case .light: String(localized: "Terang")
        case .dark: String(localized: "Gelap")
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

/// Menyamarkan semua nominal yang lewat `Format.money`. Hanya tampilan; data tidak berubah.
@Observable
final class Privacy: @unchecked Sendable {
    static let shared = Privacy()
    static let key = "privacy.hideAmounts"

    @ObservationIgnored private let defaults: UserDefaults

    /// Dipanggil begitu saldo disembunyikan, untuk membuang angka di luar aplikasi.
    @ObservationIgnored var onHide: (() -> Void)?

    var hidesAmounts: Bool {
        didSet {
            defaults.set(hidesAmounts, forKey: Self.key)
            if hidesAmounts { onHide?() }
        }
    }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        hidesAmounts = defaults.bool(forKey: Self.key)
    }
}
