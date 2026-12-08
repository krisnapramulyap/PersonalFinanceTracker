import Foundation

/// Operasi tulis yang butuh lebih dari satu panggilan atau punya aturan sendiri.
extension Session {
    /// Ambil saldo terbaru sebelum mengoreksi, agar angka basi tidak menghasilkan saldo yang salah.
    /// Mengembalikan false tanpa menulis apa pun bila saldo sudah berubah sejak ditampilkan.
    func adjustBalance(of account: Account, to actual: Decimal) async throws -> Bool {
        let detail: AccountDetail = try await call("GET", "accounts/\(account.id)")
        guard let initial = detail.account.initialBalance, detail.account.balance == account.balance else {
            dataChanged()
            return false
        }
        let plan = BalanceAdjustment(balance: detail.account.balance, initialBalance: initial, actual: actual)
        let _: OKResponse = try await call("PATCH", "accounts/\(account.id)",
                                           body: AccountChange(initialBalance: plan.newInitialBalance))
        dataChanged()
        return true
    }

    /// Versi transaksi untuk kontrol bentrok; nil bila server sudah punya nilai berbeda dari yang tampil.
    func version(of transaction: Transaction) async throws -> String? {
        let current: TransactionVersion = try await call("GET", "transactions/\(transaction.id)")
        let server = current.server
        let unchanged = server.amount == transaction.amount
            && abs(server.occurredAt.timeIntervalSince(transaction.occurredAt)) < 1
            && server.description == transaction.description
        return unchanged ? current.version : nil
    }

    func delete(_ transaction: Transaction, ifVersion: String?) async throws {
        let query = ifVersion.map { ["if_version": $0] } ?? [:]
        let _: OKResponse = try await call("DELETE", "transactions/\(transaction.id)", query: query)
        dataChanged()
    }

    /// Lampiran ditautkan lewat client_ref transaksi yang baru disimpan.
    func attach(_ jpeg: Data, toClientRef ref: String, isTransfer: Bool) async throws {
        _ = try await raw("POST", "attachments",
                          query: ["ref": ref, "kind": isTransfer ? "transfer" : "transaction", "name": "struk.jpg"],
                          upload: (jpeg, "image/jpeg"))
    }
}
