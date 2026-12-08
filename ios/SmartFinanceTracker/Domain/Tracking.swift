import Foundation

struct WidgetPref: Codable, Equatable {
    let id: String
    var visible: Bool
}

/// Mode pelacakan hanya mengubah apa yang tampil; tidak ada data yang dihapus (GET/PATCH /preferences/tracking).
struct TrackingState: Decodable, Equatable {
    var trackingMode = "advanced"
    var enabledModules: [String: Bool] = [:]
    /// Sudah digabung server dengan bawaan mode.
    var widgets: [WidgetPref] = []

    /// Widget dasbor yang ada di iPhone; yang lain hanya ada di web.
    static let phoneWidgets = ["networth", "by_category", "recent"]

    /// Gagal dimuat (offline, ruang bersama) berarti semuanya tampil.
    @MainActor
    static func load(_ session: Session) async -> TrackingState {
        (try? await session.call("GET", "preferences/tracking")) ?? TrackingState()
    }

    @MainActor
    var modules: Set<String>? {
        SmartParser.shared.modules(mode: trackingMode, overrides: enabledModules)
    }

    @MainActor
    func shows(_ module: String) -> Bool {
        modules?.contains(module) ?? true
    }

    func showsWidget(_ id: String) -> Bool {
        widgets.first { $0.id == id }?.visible ?? true
    }

    /// Urutan widget iPhone menurut preferensi.
    var phoneOrder: [WidgetPref] {
        let stored = widgets.filter { Self.phoneWidgets.contains($0.id) }
        return stored + Self.phoneWidgets.filter { id in !stored.contains { $0.id == id } }
            .map { WidgetPref(id: $0, visible: true) }
    }

    /// Susunan lengkap setelah widget iPhone diurutkan ulang; posisi widget khusus web tidak berubah.
    func widgets(replacingPhone ordered: [WidgetPref]) -> [WidgetPref] {
        var next = ordered[...]
        let kept = widgets.compactMap { Self.phoneWidgets.contains($0.id) ? next.popFirst() : $0 }
        return kept + next
    }

    /// Hanya pilihan yang berbeda dari bawaan mode yang disimpan, sama seperti web.
    @MainActor
    func overrides(setting module: String, to isOn: Bool) -> [String: Bool] {
        var next = enabledModules
        let isDefault = SmartParser.shared.modules(mode: trackingMode, overrides: [:])?.contains(module) == isOn
        next[module] = isDefault ? nil : isOn
        return next
    }
}

struct TrackingPatch: Encodable {
    var trackingMode: String? = nil
    var enabledModules: [String: Bool]? = nil
    var dashboardWidgets: [WidgetPref]? = nil
    /// Kirim `null` agar server kembali ke widget bawaan mode.
    var resetsWidgets = false

    private enum Keys: String, CodingKey { case trackingMode, enabledModules, dashboardWidgets }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: Keys.self)
        try container.encodeIfPresent(trackingMode, forKey: .trackingMode)
        try container.encodeIfPresent(enabledModules, forKey: .enabledModules)
        if resetsWidgets {
            try container.encodeNil(forKey: .dashboardWidgets)
        } else {
            try container.encodeIfPresent(dashboardWidgets, forKey: .dashboardWidgets)
        }
    }
}
