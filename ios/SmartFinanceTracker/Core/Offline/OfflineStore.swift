import Foundation

/// Transaksi yang sudah dikonfirmasi pengguna tetapi belum sampai ke server.
struct QueuedEntry: Codable, Identifiable, Equatable {
    let request: EntryRequest
    let createdAt: Date
    /// Alasan server menolaknya; nil berarti belum dicoba atau belum tersambung.
    var error: String? = nil
    /// Ruang tempat transaksi dicatat.
    var workspaceId: String? = nil

    var id: String { request.clientRef }
}

/// Berkas lokal yang terlindungi saat perangkat terkunci dan tidak ikut cadangan.
/// Antrean dipisah per akun; cache baca dihapus saat keluar atau ganti ruang keuangan.
struct OfflineStore {
    let root: URL

    static let standard = OfflineStore(root: URL.applicationSupportDirectory.appending(path: "offline"))

    /// Hanya data yang dibutuhkan untuk melihat ringkasan dan mengisi form saat offline.
    static func cacheKey(_ path: String, query: [String: String]) -> String? {
        guard ["ref", "dashboard", "net-worth", "transactions", "workspaces", "budgets/period", "preferences/tracking"].contains(path), query["q"] == nil else { return nil }
        let text = ([path] + query.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }).joined(separator: "&")
        return String(text.map { $0.isLetter || $0.isNumber || "-=&".contains($0) ? $0 : "_" }.prefix(200))
    }

    func cache(_ data: Data, key: String) {
        write(data, to: cacheFolder.appending(path: key))
    }

    func cached(key: String) -> Data? {
        try? Data(contentsOf: cacheFolder.appending(path: key))
    }

    func clearCache() {
        try? FileManager.default.removeItem(at: cacheFolder)
    }

    func queue(for user: String) -> [QueuedEntry] {
        guard let data = try? Data(contentsOf: queueFile(user)) else { return [] }
        return (try? JSONDecoder().decode([QueuedEntry].self, from: data)) ?? []
    }

    /// `false` bila gagal ditulis: pemanggil tidak boleh menganggap transaksi sudah diamankan.
    @discardableResult
    func save(_ queue: [QueuedEntry], for user: String) -> Bool {
        guard let data = try? JSONEncoder().encode(queue) else { return false }
        return write(data, to: queueFile(user))
    }

    private var cacheFolder: URL { root.appending(path: "cache") }

    private func queueFile(_ user: String) -> URL {
        root.appending(path: "queue-\(user.filter { $0.isLetter || $0.isNumber || $0 == "-" }).json")
    }

    @discardableResult
    private func write(_ data: Data, to url: URL) -> Bool {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            var folder = root
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try? folder.setResourceValues(values)
            try data.write(to: url, options: [.atomic, .completeFileProtection])
            return true
        } catch {
            return false
        }
    }
}
