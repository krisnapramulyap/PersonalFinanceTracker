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

/// Isian transaksi yang boleh diubah.
struct TransactionFields: Codable, Equatable {
    var accountId: String
    var categoryId: String?
    var amount: Decimal
    var occurredAt: Date
    var description: String?
    var note: String?
    var paymentMethod: String?

    /// Server menyimpan teks kosong sebagai null dan waktu bisa beda pecahan detik.
    func matches(_ other: TransactionFields) -> Bool {
        accountId == other.accountId && categoryId == other.categoryId && amount == other.amount
            && abs(occurredAt.timeIntervalSince(other.occurredAt)) < 1
            && (description ?? "") == (other.description ?? "") && (note ?? "") == (other.note ?? "")
            && paymentMethod == other.paymentMethod
    }

    /// Nama isian yang berbeda, untuk menjelaskan bentrok.
    func differences(from other: TransactionFields) -> [String] {
        [(String(localized: "jumlah"), amount != other.amount),
         (String(localized: "tanggal"), abs(occurredAt.timeIntervalSince(other.occurredAt)) >= 1),
         (String(localized: "rekening"), accountId != other.accountId),
         (String(localized: "kategori"), categoryId != other.categoryId),
         (String(localized: "keterangan"), (description ?? "") != (other.description ?? "")),
         (String(localized: "catatan"), (note ?? "") != (other.note ?? "")),
         (String(localized: "metode bayar"), paymentMethod != other.paymentMethod)].filter { $0.1 }.map { $0.0 }
    }
}

extension Transaction {
    /// nil bila baris ini tidak memuat isian lengkap (mis. dari ringkasan dasbor).
    var fields: TransactionFields? {
        accountId.map {
            TransactionFields(accountId: $0, categoryId: categoryId, amount: amount, occurredAt: occurredAt,
                              description: description, note: note, paymentMethod: paymentMethod)
        }
    }
}

/// Ubah atau hapus yang dibuat saat server tidak terjangkau.
struct QueuedChange: Codable, Identifiable, Equatable {
    let transactionId: String
    let title: String
    /// Isian yang dilihat pengguna saat membuat perubahan.
    var base: TransactionFields
    /// nil berarti hapus.
    let update: TransactionFields?
    var workspaceId: String? = nil
    var error: String? = nil
    /// Data di server sudah berbeda dari `base`; menunggu keputusan pengguna.
    var isConflict = false
    /// Isian server saat bentrok; nil bila transaksinya sudah dihapus.
    var current: TransactionFields? = nil

    var id: String { transactionId }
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

    func changes(for user: String) -> [QueuedChange] {
        guard let data = try? Data(contentsOf: changesFile(user)) else { return [] }
        return (try? JSONDecoder().decode([QueuedChange].self, from: data)) ?? []
    }

    @discardableResult
    func save(_ changes: [QueuedChange], for user: String) -> Bool {
        guard let data = try? JSONEncoder().encode(changes) else { return false }
        return write(data, to: changesFile(user))
    }

    private func changesFile(_ user: String) -> URL {
        root.appending(path: "changes-\(user.filter { $0.isLetter || $0.isNumber || $0 == "-" }).json")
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
