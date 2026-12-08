import Foundation

/// Kotak titipan antara Share Extension dan aplikasi, di folder App Group.
/// Hanya berisi kiriman yang belum diperiksa; tidak ada kredensial.
struct SharedInbox {
    static let maxImageBytes = 15_000_000
    static let maxTextLength = 2_000

    enum Item: Identifiable, Equatable {
        case image(URL)
        case text(URL)

        var url: URL {
            switch self {
            case .image(let url), .text(let url): url
            }
        }
        var id: URL { url }
    }

    enum Failure: LocalizedError {
        case empty, tooLarge
        var errorDescription: String? {
            switch self {
            case .empty: "Tidak ada gambar atau teks yang bisa dibaca."
            case .tooLarge: "Gambar terlalu besar (maksimal 15 MB)."
            }
        }
    }

    let folder: URL

    static var shared: SharedInbox? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String,
              let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
        return SharedInbox(folder: root.appendingPathComponent("inbox", isDirectory: true))
    }

    func add(text: String) throws {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { throw Failure.empty }
        try write(Data(trimmed.prefix(Self.maxTextLength).utf8), extension: "txt")
    }

    func add(imageAt source: URL) throws {
        let size = try source.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size > 0 else { throw Failure.empty }
        guard size <= Self.maxImageBytes else { throw Failure.tooLarge }
        try write(Data(contentsOf: source), extension: "image")
    }

    /// Kiriman tertua yang belum diperiksa.
    var next: Item? {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        guard let name = names.filter({ $0.hasSuffix(".txt") || $0.hasSuffix(".image") }).min() else { return nil }
        let url = folder.appendingPathComponent(name)
        return name.hasSuffix(".txt") ? .text(url) : .image(url)
    }

    func remove(_ item: Item) { try? FileManager.default.removeItem(at: item.url) }

    func clear() { try? FileManager.default.removeItem(at: folder) }

    private func write(_ data: Data, extension suffix: String) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        // Nama diawali waktu supaya urutannya mengikuti urutan kiriman.
        let name = String(format: "%017.3f-%@.%@", Date().timeIntervalSince1970, UUID().uuidString, suffix)
        try data.write(to: folder.appendingPathComponent(name), options: [.atomic, .completeFileProtection])
    }
}
