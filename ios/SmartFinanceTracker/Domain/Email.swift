import Foundation

/// `GET /inbox/connect` → `gmail`.
struct EmailStatus: Decodable {
    /// Server sudah disetel untuk Gmail.
    let available: Bool
    let connected: Bool
    let email: String?
    /// "active" atau "needs_reauth".
    let status: String?
    let lastSyncAt: Date?

    var needsReconnect: Bool { status == "needs_reauth" }
}

/// Satu draf di kotak masuk (dari teks yang ditempel atau dari Gmail). Belum menjadi transaksi.
struct InboxItem: Decodable, Identifiable, Equatable {
    struct Draft: Decodable, Equatable {
        let kind: String
        let amount: Decimal
        var merchant: String? = nil
        var description: String? = nil
        var occurredAt: Date? = nil
        var bank: String? = nil
        /// Arah uang tidak jelas dari teksnya.
        var uncertain: Bool? = nil
    }

    let id: String
    let status: String
    var subject: String? = nil
    var snippet: String? = nil
    var receivedAt: Date? = nil
    let draft: Draft

    var title: String { draft.merchant ?? draft.description ?? subject ?? String(localized: "Notifikasi bank") }
    var date: Date? { draft.occurredAt ?? receivedAt }

    /// `id` item menjadi client_ref: konfirmasi ulang tidak menggandakan, dan server menandai item sudah tercatat.
    /// Kategori sengaja dibiarkan kosong untuk dipilih pengguna.
    func transactionDraft(accountId: String?, now: Date = .now) -> TransactionDraft {
        TransactionDraft(
            id: id, kind: draft.kind == "income" ? .income : .expense,
            amountText: MoneyText.string(draft.amount),
            note: draft.description ?? draft.merchant ?? "", categoryId: nil, accountId: accountId, person: "",
            date: min(date ?? now, now), merchant: draft.merchant.map { String($0.prefix(120)) }, source: "email",
            unresolved: draft.uncertain == true ? ["kind"] : [])
    }
}

struct InboxList: Decodable {
    let items: [InboxItem]
}

/// Rekening yang disarankan untuk sebuah bank: pilihan terakhir pengguna, atau satu-satunya rekening yang namanya memuat bank itu.
struct BankAccountMemory {
    var defaults: UserDefaults = .standard

    func suggestion(for bank: String?, in accounts: [Account]) -> String? {
        guard let bank else { return nil }
        if let last = defaults.string(forKey: key(bank)), accounts.contains(where: { $0.id == last }) { return last }
        let matches = accounts.filter { $0.name.localizedCaseInsensitiveContains(bank) }
        return matches.count == 1 ? matches[0].id : nil
    }

    func remember(_ accountId: String?, for bank: String?) {
        guard let bank, let accountId else { return }
        defaults.set(accountId, forKey: key(bank))
    }

    private func key(_ bank: String) -> String { "inbox.account.\(bank)" }
}
