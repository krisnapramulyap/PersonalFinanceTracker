import Foundation

enum DraftKind: String, Decodable, CaseIterable {
    case expense, income, transfer
    case debtPayable = "debt_payable"
    case debtReceivable = "debt_receivable"
    case debtRepay = "debt_repay"
    case debtCollect = "debt_collect"

    var title: String {
        switch self {
        case .expense: String(localized: "Pengeluaran")
        case .income: String(localized: "Pemasukan")
        case .transfer: String(localized: "Transfer")
        case .debtPayable: String(localized: "Saya berutang")
        case .debtReceivable: String(localized: "Saya meminjamkan")
        case .debtRepay: String(localized: "Saya bayar utang")
        case .debtCollect: String(localized: "Orang bayar ke saya")
        }
    }

    var usesCategory: Bool { self == .expense || self == .income }
    var isDebt: Bool { rawValue.hasPrefix("debt_") }
}

/// Satu transaksi hasil ketikan, suara, atau struk yang menunggu konfirmasi pengguna.
struct TransactionDraft: Identifiable, Equatable {
    /// Juga client_ref: menyimpan ulang tidak membuat transaksi ganda.
    let id: String
    var kind: DraftKind
    var amountText: String
    var note: String
    var categoryId: String?
    var accountId: String?
    var toAccountId: String?
    var person: String
    var date: Date
    var merchant: String? = nil
    var items: [ReceiptItem]? = nil
    var paymentMethod: String? = nil
    var source: String
    /// Kolom yang tidak bisa dipastikan dari kalimat dan harus diperiksa pengguna.
    var unresolved: Set<String> = []
    /// Hasil kirim sebelumnya tidak diketahui: isi dikunci agar kirim ulang tetap sama.
    var isLocked = false
    var error: String? = nil

    var amount: Decimal? { MoneyText.parse(amountText) }

    var problem: String? {
        guard let amount, amount > 0 else { return String(localized: "Isi nominalnya.") }
        guard let accountId else { return String(localized: "Pilih rekening.") }
        if kind == .transfer, toAccountId == nil || toAccountId == accountId { return String(localized: "Pilih rekening tujuan yang berbeda.") }
        if kind.usesCategory, categoryId == nil { return String(localized: "Pilih kategori.") }
        if kind.isDebt, person.trimmingCharacters(in: .whitespaces).isEmpty { return String(localized: "Isi nama orangnya.") }
        if !unresolved.isEmpty { return String(localized: "Periksa bagian yang ditandai.") }
        return nil
    }

    var request: EntryRequest? {
        guard problem == nil, let amount, let accountId else { return nil }
        let text = note.trimmingCharacters(in: .whitespaces)
        return EntryRequest(clientRef: id, kind: kind.rawValue, amount: amount, accountId: accountId,
                            toAccountId: kind == .transfer ? toAccountId : nil,
                            categoryId: kind.usesCategory ? categoryId : nil,
                            occurredAt: date, description: text.isEmpty ? nil : String(text.prefix(200)),
                            personName: kind.isDebt ? person.trimmingCharacters(in: .whitespaces) : nil,
                            source: source, merchant: merchant, items: items, paymentMethod: paymentMethod)
    }

    @MainActor
    static func from(_ parsed: [ParsedItem], reference: ReferenceData) -> [TransactionDraft] {
        let accounts = reference.accounts.filter(\.active)
        return parsed.map { item in
            // Sama seperti web: rekening yang tidak disebut diisi rekening pertama, dan tetap bisa diganti.
            let account = item.accountId
                ?? accounts.first { item.kind != .transfer || $0.id != item.toAccountId }?.id
            let category = item.kind.usesCategory
                ? SmartParser.shared.categoryID(named: item.categoryName, kind: item.kind.rawValue, in: reference.categories)
                : nil
            return TransactionDraft(
                id: UUID().uuidString.lowercased(), kind: item.kind, amountText: MoneyText.string(item.amount),
                note: item.description, categoryId: category, accountId: account, toAccountId: item.toAccountId,
                person: item.person ?? "", date: item.occurredAt, source: "voice",
                unresolved: Set((item.ambiguities ?? []).map(\.field)))
        }
    }

    @MainActor
    static func from(_ receipt: ParsedReceipt, reference: ReferenceData, now: Date = .now) -> TransactionDraft {
        TransactionDraft(
            id: UUID().uuidString.lowercased(), kind: .expense,
            amountText: receipt.total.map { MoneyText.string($0) } ?? "",
            note: receipt.merchant.map { String(localized: "Belanja di \($0)") } ?? (receipt.isTransferProof == true ? String(localized: "Bukti transfer") : ""),
            categoryId: SmartParser.shared.categoryID(named: receipt.categoryName, kind: "expense", in: reference.categories),
            accountId: reference.accounts.first(where: \.active)?.id, person: "",
            date: receipt.date ?? now,
            merchant: receipt.merchant.map { String($0.prefix(120)) },
            items: receipt.items.isEmpty ? nil : Array(receipt.items.prefix(60)),
            paymentMethod: receipt.paymentMethod, source: "ocr")
    }
}
