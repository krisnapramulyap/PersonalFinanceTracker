import Foundation
import SwiftData

/// Salinan lokal baris server dari `GET /sync`. Bukan sumber kebenaran: tidak ada saldo atau total yang dihitung
/// dari sini, hanya untuk membaca riwayat saat offline dan mengetahui ada perubahan.
@Model final class CachedRecord {
    @Attribute(.unique) var key: String
    var scope: String
    var table: String
    var recordId: String
    var data: Data

    init(scope: String, table: String, recordId: String, data: Data) {
        key = "\(scope)|\(table)|\(recordId)"
        self.scope = scope
        self.table = table
        self.recordId = recordId
        self.data = data
    }
}

@Model final class SyncState {
    @Attribute(.unique) var scope: String
    var cursor: Int
    var syncedAt: Date
    var fullSyncAt: Date

    init(scope: String, cursor: Int, now: Date) {
        self.scope = scope
        self.cursor = cursor
        syncedAt = now
        fullSyncAt = now
    }
}

/// Nilai JSON apa adanya; angka disimpan sebagai `Decimal` agar nominal tidak berubah.
enum RawJSON: Codable, Equatable {
    case null, bool(Bool), number(Decimal), string(String), array([RawJSON]), object([String: RawJSON])

    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        if value.decodeNil() { self = .null }
        else if let bool = try? value.decode(Bool.self) { self = .bool(bool) }
        else if let number = try? value.decode(Decimal.self) { self = .number(number) }
        else if let text = try? value.decode(String.self) { self = .string(text) }
        else if let list = try? value.decode([RawJSON].self) { self = .array(list) }
        else { self = .object(try value.decode([String: RawJSON].self)) }
    }

    func encode(to encoder: Encoder) throws {
        var value = encoder.singleValueContainer()
        switch self {
        case .null: try value.encodeNil()
        case .bool(let bool): try value.encode(bool)
        case .number(let number): try value.encode(number)
        case .string(let text): try value.encode(text)
        case .array(let list): try value.encode(list)
        case .object(let object): try value.encode(object)
        }
    }

    var text: String? {
        if case .string(let text) = self { return text }
        return nil
    }
}

struct SyncChange: Decodable {
    let op: String
    let table: String
    let id: String
    var data: [String: RawJSON]? = nil
}

struct SyncPage: Decodable {
    let changes: [SyncChange]
    let cursor: Int
    let hasMore: Bool
}

struct TransactionFilter {
    var kind = "all"
    var accountId = ""
    var categoryId = ""
    var search = ""
}

@MainActor
final class SyncStore {
    private let container: ModelContainer
    private var context: ModelContext { container.mainContext }

    init?(url: URL? = nil) {
        let configuration = url.map { ModelConfiguration(url: $0) } ?? ModelConfiguration(isStoredInMemoryOnly: true)
        guard let container = try? ModelContainer(for: CachedRecord.self, SyncState.self, configurations: configuration) else { return nil }
        self.container = container
    }

    /// Penyimpanan aplikasi: terlindungi saat perangkat terkunci dan tidak ikut cadangan.
    static func standard() -> SyncStore? {
        var folder = URL.applicationSupportDirectory.appending(path: "sync")
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
                                                 attributes: [.protectionKey: FileProtectionType.complete])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? folder.setResourceValues(values)
        return SyncStore(url: folder.appending(path: "cache.store"))
    }

    func state(_ scope: String) -> SyncState? {
        try? context.fetch(FetchDescriptor<SyncState>(predicate: #Predicate { $0.scope == scope })).first
    }

    /// Menerapkan perubahan dan cursor dalam satu penyimpanan. `replacing` = hasil sinkronisasi penuh:
    /// baris yang tidak ikut dikirim dibuang. Mengembalikan jumlah baris yang benar-benar berubah.
    @discardableResult
    func apply(_ changes: [SyncChange], cursor: Int, scope: String, replacing: Bool, now: Date = .now) throws -> Int {
        let existing = try context.fetch(FetchDescriptor<CachedRecord>(predicate: #Predicate { $0.scope == scope }))
        var records = Dictionary(uniqueKeysWithValues: existing.map { ($0.key, $0) })
        var seen: Set<String> = []
        var changed = 0
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        for change in changes {
            let key = "\(scope)|\(change.table)|\(change.id)"
            if change.op == "delete" {
                seen.remove(key)
                if let record = records.removeValue(forKey: key) {
                    context.delete(record)
                    changed += 1
                }
                continue
            }
            guard let row = change.data else { continue }
            let data = try encoder.encode(row)
            seen.insert(key)
            if let record = records[key] {
                if record.data != data {
                    record.data = data
                    changed += 1
                }
            } else {
                let record = CachedRecord(scope: scope, table: change.table, recordId: change.id, data: data)
                context.insert(record)
                records[key] = record
                changed += 1
            }
        }
        if replacing {
            for (key, record) in records where !seen.contains(key) {
                context.delete(record)
                changed += 1
            }
        }
        if let state = state(scope) {
            state.cursor = cursor
            state.syncedAt = now
            if replacing { state.fullSyncAt = now }
        } else {
            context.insert(SyncState(scope: scope, cursor: cursor, now: now))
        }
        try context.save()
        return changed
    }

    /// Riwayat dari salinan lokal, dengan saringan yang sama seperti `GET /transactions`.
    func transactions(scope: String, filter: TransactionFilter) -> [Transaction] {
        let kinds: [String: Set<String>] = [
            "income": ["income"], "expense": ["expense"], "transfer": ["transfer_in", "transfer_out"],
            "debt": ["debt_in", "debt_out", "debt_repay", "debt_collect"],
        ]
        let accounts = rows("accounts", scope: scope)
        let categories = rows("categories", scope: scope)
        let needle = filter.search.trimmingCharacters(in: .whitespaces)
        let encoder = JSONEncoder()
        return rows("transactions", scope: scope).values.compactMap { row -> Transaction? in
            var row = row
            if let wanted = kinds[filter.kind], !wanted.contains(row["kind"]?.text ?? "") { return nil }
            if !filter.accountId.isEmpty && row["account_id"]?.text != filter.accountId { return nil }
            if !filter.categoryId.isEmpty && row["category_id"]?.text != filter.categoryId { return nil }
            if !needle.isEmpty && !["description", "merchant", "note"].contains(where: {
                row[$0]?.text?.localizedCaseInsensitiveContains(needle) == true
            }) { return nil }
            row["account_name"] = row["account_id"]?.text.flatMap { accounts[$0]?["name"] } ?? .string("")
            row["category_name"] = row["category_id"]?.text.flatMap { categories[$0]?["name"] } ?? .null
            guard let data = try? encoder.encode(row) else { return nil }
            return try? JSONCoding.decoder.decode(Transaction.self, from: data)
        }
        .sorted { ($0.occurredAt, $1.id) > ($1.occurredAt, $0.id) }
    }

    /// Membuang salinan ruang yang tidak lagi boleh diakses.
    func keep(scopes: Set<String>, user: String) {
        let prefix = "\(user)|"
        for record in (try? context.fetch(FetchDescriptor<CachedRecord>())) ?? []
        where record.scope.hasPrefix(prefix) && !scopes.contains(record.scope) {
            context.delete(record)
        }
        for state in (try? context.fetch(FetchDescriptor<SyncState>())) ?? []
        where state.scope.hasPrefix(prefix) && !scopes.contains(state.scope) {
            context.delete(state)
        }
        try? context.save()
    }

    func clear() {
        try? context.delete(model: CachedRecord.self)
        try? context.delete(model: SyncState.self)
        try? context.save()
    }

    private func rows(_ table: String, scope: String) -> [String: [String: RawJSON]] {
        let found = (try? context.fetch(FetchDescriptor<CachedRecord>(
            predicate: #Predicate { $0.scope == scope && $0.table == table }))) ?? []
        return found.reduce(into: [:]) { result, record in
            result[record.recordId] = try? JSONDecoder().decode([String: RawJSON].self, from: record.data)
        }
    }
}
