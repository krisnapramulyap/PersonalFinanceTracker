import Foundation

/// `GET /rules`. Aturan hanya menyarankan isi draf di Kotak masuk; tidak pernah mengubah transaksi tersimpan.
struct TransactionRule: Decodable, Identifiable, Equatable {
    let id: String
    var name: String
    var priority: Int
    var isActive: Bool
    var matchText: String? = nil
    var matchKind: String? = nil
    var minAmount: Decimal? = nil
    var maxAmount: Decimal? = nil
    var setCategoryId: String? = nil
    var setAccountId: String? = nil
    var setNote: String? = nil
}

struct RuleList: Decodable { let rules: [TransactionRule] }

/// Isi form. `PUT` mengganti seluruh aturan, jadi syarat nominal dan catatan dari web ikut dikirim kembali.
struct RuleDraft: Encodable, Equatable {
    var name = ""
    var priority = 100
    var isActive = true
    var matchText: String? = nil
    var matchKind: String? = nil
    var minAmount: Decimal? = nil
    var maxAmount: Decimal? = nil
    var setCategoryId: String? = nil
    var setAccountId: String? = nil
    var setNote: String? = nil

    init() {}

    init(_ rule: TransactionRule) {
        name = rule.name
        priority = rule.priority
        isActive = rule.isActive
        matchText = rule.matchText
        matchKind = rule.matchKind
        minAmount = rule.minAmount
        maxAmount = rule.maxAmount
        setCategoryId = rule.setCategoryId
        setAccountId = rule.setAccountId
        setNote = rule.setNote
    }

    /// Teks dirapikan; nama kosong diisi dari teks yang dicari.
    var cleaned: RuleDraft {
        var copy = self
        let text = (matchText ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        copy.matchText = text.isEmpty ? nil : String(text.prefix(80))
        let title = name.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.name = String((title.isEmpty ? text : title).prefix(80))
        return copy
    }

    /// Syarat yang sama dengan server: minimal satu syarat dan satu hasil.
    var isValid: Bool {
        let draft = cleaned
        return !draft.name.isEmpty
            && (draft.matchText != nil || matchKind != nil || minAmount != nil || maxAmount != nil)
            && (setCategoryId != nil || setAccountId != nil || setNote != nil)
    }
}
