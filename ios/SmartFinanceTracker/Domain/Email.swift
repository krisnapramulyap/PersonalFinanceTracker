import Foundation

struct EmailStatus: Decodable {
    let available: Bool
    let connected: Bool
    let email: String?
    let lastSyncAt: Date?
    let needsReconnect: Bool
}

/// Hasil bacaan satu email bank yang menunggu diperiksa.
struct EmailImport: Decodable, Identifiable, Equatable {
    let id: String
    let status: String
    var bank: String? = nil
    var subject: String? = nil
    var kind: String? = nil
    var amount: Decimal? = nil
    var occurredAt: Date? = nil
    var merchant: String? = nil
    var last4: String? = nil
    /// Rekening yang pernah dipilih untuk bank dan nomor ini.
    var accountId: String? = nil

    var title: String { merchant ?? subject ?? "Notifikasi \(bank ?? "bank")" }

    var warning: String? {
        switch status {
        case "possible_duplicate": "Mungkin sudah tercatat"
        case "failed": "Nominal tidak terbaca"
        default: nil
        }
    }

    /// `id` impor menjadi client_ref, sehingga konfirmasi ulang tidak membuat transaksi ganda.
    /// Rekening yang belum dikenal dan kategori sengaja dibiarkan kosong untuk dipilih pengguna.
    func draft(now: Date = .now) -> TransactionDraft {
        TransactionDraft(
            id: id, kind: kind == "income" ? .income : .expense,
            amountText: amount.map(MoneyText.string) ?? "",
            note: merchant ?? subject ?? "", categoryId: nil, accountId: accountId, person: "",
            date: min(occurredAt ?? now, now), merchant: merchant, source: "import",
            unresolved: kind == nil ? ["kind"] : [])
    }
}

struct EmailImportList: Decodable {
    let items: [EmailImport]
}

enum EmailCallback {
    static let scheme = "sftracker"

    static func values(from url: URL) -> (code: String, state: String)? {
        guard url.scheme == scheme, url.host() == "gmail",
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let code = items.first(where: { $0.name == "code" })?.value,
              let state = items.first(where: { $0.name == "state" })?.value else { return nil }
        return (code, state)
    }
}
