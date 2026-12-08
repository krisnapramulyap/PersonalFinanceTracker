import XCTest
@testable import SmartFinanceTracker

/// Memakai model dan antrean aplikasi terhadap backend asli yang dijalankan lokal.
/// Dilewati kecuali `SFT_LIVE_SERVER` diisi (lihat docs/ios/TEST_PLAN.md). Hanya menerima alamat loopback:
/// tes ini mendaftarkan akun dan menulis data.
@MainActor
final class LiveContractTests: XCTestCase {
    private var server: URL!
    private var session: Session!
    private var email = ""
    private let password = "Uji-\(UUID().uuidString)"

    override func setUp() async throws {
        let address = ProcessInfo.processInfo.environment["SFT_LIVE_SERVER"] ?? ""
        guard let url = URL(string: address), ["127.0.0.1", "localhost"].contains(url.host()) else {
            throw XCTSkip("Isi SFT_LIVE_SERVER dengan alamat server lokal.")
        }
        server = url
        email = "uji-\(UUID().uuidString.prefix(8).lowercased())@contoh.test"
        var register = URLRequest(url: url.appending(path: "api/auth/register"))
        register.httpMethod = "POST"
        register.setValue("application/json", forHTTPHeaderField: "Content-Type")
        register.httpBody = try JSONSerialization.data(withJSONObject: ["name": "Uji", "email": email, "password": password])
        let (_, response) = try await URLSession.shared.data(for: register)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        session = Session(store: MemoryStore(), urlSession: URLSession(configuration: .ephemeral), server: url,
                          ai: .forTests(), offline: .forTests(), mirror: try XCTUnwrap(SyncStore()))
        try await session.signIn(email: email, password: password, deviceName: "Tes kontrak")
    }

    /// Satu kegagalan tidak boleh menyembunyikan yang lain.
    @discardableResult
    private func step<T>(_ name: String, _ work: () async throws -> T) async -> T? {
        do {
            return try await work()
        } catch {
            XCTFail("\(name): \(error)")
            return nil
        }
    }

    private func get<T: Decodable>(_ path: String, _ query: [String: String] = [:], as type: T.Type = T.self) async -> T? {
        await step("GET \(path)") { try await session.call("GET", path, query: query) as T }
    }

    @discardableResult
    private func send(_ method: String, _ path: String, _ body: (any Encodable)? = nil) async -> Bool {
        await step("\(method) \(path)") { try await session.call(method, path, body: body) as OKResponse } != nil
    }

    private func entry(_ kind: String, _ amount: Decimal, _ account: String, to: String? = nil,
                       category: String? = nil, _ description: String) -> EntryRequest {
        EntryRequest(clientRef: UUID().uuidString, kind: kind, amount: amount, accountId: account, toAccountId: to,
                     categoryId: category, occurredAt: .now, description: description)
    }

    private func transaction(_ description: String) async -> Transaction? {
        let page: TransactionPage? = await get("transactions", ["limit": "100"])
        return page?.rows.first { $0.description == description }
    }

    func testEveryScreenCanReadWhatTheRealServerSends() async throws {
        await session.identify()
        await send("POST", "accounts", NewAccount(name: "BCA", type: "bank", initialBalance: 10_000_000))
        await send("POST", "accounts", NewAccount(name: "Tunai", type: "cash", initialBalance: 500_000))
        await send("POST", "accounts", NewAccount(name: "Kartu", type: "credit", initialBalance: 0))
        await send("POST", "accounts", NewAccount(name: "Sekuritas", type: "investment", initialBalance: 0))
        let loaded: ReferenceData? = await get("ref")
        let reference = try XCTUnwrap(loaded)
        func account(_ type: String) throws -> String { try XCTUnwrap(reference.accounts.first { $0.type == type }).id }
        let bank = try account("bank"), cash = try account("cash"), card = try account("credit")
        let food = try XCTUnwrap(reference.categories.first { $0.kind == "expense" }).id
        let salary = try XCTUnwrap(reference.categories.first { $0.kind == "income" }).id

        await send("POST", "entries", entry("income", 5_000_000, bank, category: salary, "Gaji"))
        await send("POST", "entries", entry("expense", 48_000, bank, category: food, "Makan siang"))
        await send("POST", "entries", entry("expense", 120_000, card, category: food, "Belanja kartu"))
        await send("POST", "entries", entry("transfer", 100_000, bank, to: cash, "Tarik tunai"))

        // Pocket dan jadwal
        await send("POST", "pockets", NewPocket(accountId: bank, name: "Harian", targetAmount: 2_000_000, initialAmount: 500_000))
        await send("POST", "pockets", NewPocket(accountId: bank, name: "Darurat", targetAmount: nil, initialAmount: 100_000))
        let pockets: PocketList? = await get("pockets", ["account": bank])
        if let all = pockets?.pockets, all.count == 2 {
            await send("POST", "pockets/move", PocketMove(fromPocketId: all[0].id, toPocketId: all[1].id, amount: 10_000))
            await send("POST", "pockets/\(all[0].id)/allocate", PocketAdjustment(direction: "in", amount: 5_000))
            await send("PATCH", "pockets/\(all[0].id)", PocketChange(name: "Harian", targetAmount: nil))
            await send("POST", "pocket-schedules", NewSchedule(pocketId: all[0].id, amount: 50_000, period: "monthly",
                                                              startDate: "2027-01-01", onShort: "skip"))
            let _: PocketDetail? = await get("pockets/\(all[0].id)")
            let _: ScheduleList? = await get("pocket-schedules", ["account": bank])
            _ = await step("hapus pocket") {
                try await session.call("DELETE", "pockets/\(all[1].id)", query: ["release": "1"]) as DeletedPocket
            }
        }

        // Kartu kredit
        await send("PUT", "accounts/\(card)/card", CardInfo(creditLimit: 5_000_000, statementDay: 5, dueDay: 20))
        let _: CardResponse? = await get("accounts/\(card)/card")
        await send("POST", "reservations", NewReservation(creditAccountId: card, sourceAccountId: bank, sourcePocketId: nil, amount: 50_000))
        let _: ReservationList? = await get("reservations", ["credit": card])
        let _: AccountDetail? = await get("accounts/\(bank)")
        let _: AccountAdjustmentList? = await get("accounts/\(bank)/adjustments")

        // Rencana
        await send("POST", "savings", NewGoal(name: "Liburan", targetAmount: 3_000_000, targetDate: "2027-06-01", accountId: bank))
        let goals: SavingsList? = await get("savings")
        if let goal = goals?.rows.first {
            await send("POST", "savings/\(goal.id)/moves", NewSavingsMove(kind: "deposit", amount: 25_000, clientRef: UUID().uuidString))
            let _: SavingsDetail? = await get("savings/\(goal.id)")
        }
        await send("POST", "debts", NewDebt(direction: "payable", personName: "Andi", amount: 200_000, accountId: bank,
                                           occurredAt: .now, dueDate: "2027-01-05", description: nil, clientRef: UUID().uuidString))
        let debts: DebtList? = await get("debts")
        if let debt = debts?.rows.first {
            await send("POST", "debts/\(debt.id)/payments", NewDebtPayment(amount: 50_000, accountId: bank, paidAt: .now,
                                                                          clientRef: UUID().uuidString))
            let _: DebtDetail? = await get("debts/\(debt.id)")
        }
        for kind in [RecurringKind.bill, .subscription] {
            await send("POST", kind.rawValue, RecurringInput(
                kind: kind, name: "Rutin \(kind.rawValue)", amount: 100_000, date: "2027-01-10", repeats: "monthly",
                accountId: bank, categoryId: food, totalInstallments: nil, autoRecord: false))
            let list: RecurringList? = await get(kind.rawValue)
            if let item = list?.rows.first {
                await send("POST", "\(kind.rawValue)/\(item.id)/pay", RecurringPay(accountId: bank, amount: 100_000,
                                                                                  paidAt: .now, clientRef: UUID().uuidString))
                let _: RecurringDetail? = await get("\(kind.rawValue)/\(item.id)")
            }
        }

        // Kategori
        await send("POST", "categories", NewCategory(name: "Kopi", kind: "expense", parentId: food))
        let after: ReferenceData? = await get("ref", ["all": "1"])
        if let coffee = after?.categories.first(where: { $0.name == "Kopi" }) {
            await send("PATCH", "categories/\(coffee.id)", CategoryChange(name: "Kopi susu", icon: "circle", color: "#64748b"))
            let _: CategoryUsage? = await get("categories/\(coffee.id)")
            await send("DELETE", "categories/\(coffee.id)")
        }

        // Ringkasan, anggaran, laporan, preferensi
        let month = Format.month(.now)
        let tz = Format.timeZone.identifier
        let range = ["start": Date.now.addingTimeInterval(-86_400 * 30).formatted(.iso8601),
                     "end": Date.now.addingTimeInterval(86_400).formatted(.iso8601), "tz": tz]
        let _: Dashboard? = await get("dashboard", range)
        let _: NetWorth? = await get("net-worth")
        let _: Report? = await get("reports", range)
        let _: Insights? = await get("insights", ["tz": tz])
        await send("POST", "budgets", BudgetRequest(categoryId: food, month: month, amount: 1_000_000))
        let _: BudgetProgress? = await get("budgets", ["month": month, "tz": tz])
        await send("PUT", "budgets/period", PeriodPrefs(periodMode: "payday", paydayDay: 25, budgetRollover: true))
        let period: PeriodPrefs? = await get("budgets/period")
        XCTAssertEqual(period?.paydayDay, 25)
        let _: BudgetProgress? = await get("budgets", ["month": month, "tz": tz])
        let _: TrackingState? = await get("preferences/tracking")
        let tracked = await step("PATCH preferences/tracking") {
            try await session.call("PATCH", "preferences/tracking", body: TrackingPatch(
                trackingMode: "standard", dashboardWidgets: [WidgetPref(id: "recent", visible: true)])) as TrackingState
        }
        XCTAssertEqual(tracked?.trackingMode, "standard")
        _ = await step("reset widget") {
            try await session.call("PATCH", "preferences/tracking", body: TrackingPatch(resetsWidgets: true)) as TrackingState
        }
        let _: ReminderList? = await get("reminders")
        await send("POST", "reminders/read", ReadChange(all: true))
        let _: DeviceSessionList? = await get("auth/sessions")
        let _: AIKeyStatus? = await get("ai/key")
        let _: InboxList? = await get("inbox")
        for path in ["export", "backup"] {
            let data = await step(path) { try await session.raw("GET", path, query: path == "export" ? range.merging(["format": "xlsx"]) { $1 } : [:]) }
            XCTAssertFalse(data?.isEmpty ?? true, path)
        }

        // Impor
        let row = ImportEntry(date: "2026-11-01", kind: "expense", amount: 15_000, description: "Impor uji", categoryId: food)
        struct Anything: Decodable {}
        _ = await step("import/check") {
            try await session.call("POST", "import/check", body: ImportCheck(accountId: bank, rows: [row])) as Anything
        }
        _ = await step("import/commit") {
            try await session.call("POST", "import/commit", body: ImportCommit(accountId: bank, fileName: "uji.csv", tz: tz, rows: [row])) as Anything
        }
        let imports: ImportHistory? = await get("import/history")
        if let record = imports?.rows.first {
            _ = await step("batalkan impor") { try await session.call("DELETE", "import/\(record.id)") as Anything }
        }

        // Investasi
        _ = await step("aset baru") {
            try await session.call("POST", "investments", body: NewHolding(
                accountId: try account("investment"), name: "Emas", assetType: "gold", symbol: nil, units: 1,
                costBasis: 1_000_000, marketValue: 1_100_000, note: nil)) as Anything
        }
        let portfolio: Portfolio? = await get("investments")
        if let holding = portfolio?.holdings.first {
            let _: TradeList? = await get("investments/\(holding.id)/trades")
            let _: PriceList? = await get("investments/\(holding.id)/prices")
            let trade = NewTrade(type: "buy", units: 1, price: 1_000_000, total: nil, fee: 0, occurredAt: .now,
                                 note: "", cashAccountId: bank, clientRef: UUID().uuidString)
            XCTAssertNotNil(trade)
            if let trade { await send("POST", "investments/\(holding.id)/trades", trade) }
            await send("POST", "investments/\(holding.id)/prices", NewPrice(price: 1_200_000, asOf: "2026-12-01"))
            await send("PATCH", "investments/\(holding.id)", HoldingChange(name: "Emas batangan", assetType: "gold"))
            let _: Portfolio? = await get("investments")
            let _: TradeList? = await get("investments/\(holding.id)/trades")
            let _: PriceList? = await get("investments/\(holding.id)/prices")
        }

        // Penyesuaian saldo dan kotak masuk
        let accounts: ReferenceData? = await get("ref")
        if let wallet = accounts?.accounts.first(where: { $0.id == cash }) {
            _ = await step("sesuaikan saldo") { try await session.adjustBalance(of: wallet, to: 123_000) }
            let history: AccountAdjustmentList? = await get("accounts/\(cash)/adjustments")
            XCTAssertNotNil(history)
        }
        await send("POST", "inbox", ["text": "Pembayaran QRIS Rp25.000 di Warung Uji berhasil"])
        let _: InboxList? = await get("inbox")

        // Ruang keuangan
        await send("POST", "workspaces", ["name": "Keluarga", "kind": "shared"])
        let spaces: WorkspaceState? = await get("workspaces")
        if let shared = spaces?.list.first(where: { $0.name == "Keluarga" }) {
            let _: MemberList? = await get("workspaces/\(shared.id)/members")
        }

        // Detail transaksi
        if let lunch = await transaction("Makan siang") {
            await send("POST", "transactions/\(lunch.id)/refunds", RefundRequest(
                amount: 8_000, accountId: bank, occurredAt: .now, note: nil, clientRef: UUID().uuidString))
            let _: RefundList? = await get("transactions/\(lunch.id)/refunds")
            let _: AttachmentList? = await get("transactions/\(lunch.id)/attachments")
        }

        let synced = await session.sync()
        XCTAssertTrue(synced)
        XCTAssertFalse(session.localTransactions(TransactionFilter()).isEmpty)
    }

    func testOfflineEditAndDeleteAgainstTheRealServer() async throws {
        await session.identify()
        await send("POST", "accounts", NewAccount(name: "BCA", type: "bank", initialBalance: 1_000_000))
        let loaded: ReferenceData? = await get("ref")
        let reference = try XCTUnwrap(loaded)
        let bank = try XCTUnwrap(reference.accounts.first).id
        let food = try XCTUnwrap(reference.categories.first { $0.kind == "expense" }).id
        await send("POST", "entries", entry("expense", 48_000, bank, category: food, "Makan siang"))
        await send("POST", "entries", entry("expense", 10_000, bank, category: food, "Parkir"))
        await session.sync()
        let found = await transaction("Makan siang")
        let lunch = try XCTUnwrap(found)

        // Ubah tanpa bentrok. Baris dari daftar harus cocok dengan salinan sinkronisasi.
        var fields = try XCTUnwrap(lunch.fields)
        fields.amount = 50_000
        try session.queueChange(lunch, update: fields)
        await session.flush()
        XCTAssertEqual(session.changes, [], "ubah yang tidak bentrok harus terkirim")
        let edited = await transaction("Makan siang")
        XCTAssertEqual(edited?.amount, 50_000)

        // Diubah di tempat lain setelah perubahan dibuat → ditahan, lalu bisa ditimpa.
        let base = try XCTUnwrap(edited)
        var mine = try XCTUnwrap(base.fields)
        mine.amount = 70_000
        try session.queueChange(base, update: mine)
        let current: TransactionVersion = try await session.call("GET", "transactions/\(base.id)")
        await send("PATCH", "transactions/\(base.id)", TransactionUpdate(
            accountId: bank, categoryId: food, amount: 50_000, occurredAt: base.occurredAt,
            description: "Makan siang", note: "dari web", paymentMethod: base.paymentMethod, ifVersion: current.version))
        await session.flush()
        let conflict = try XCTUnwrap(session.changes.first)
        XCTAssertTrue(conflict.isConflict)
        XCTAssertEqual(conflict.current?.differences(from: conflict.base), ["catatan"])
        await session.overwrite(conflict)
        XCTAssertEqual(session.changes, [])
        let overwritten = await transaction("Makan siang")
        XCTAssertEqual(overwritten?.amount, 70_000)

        // Hapus.
        let other = await transaction("Parkir")
        try session.queueChange(try XCTUnwrap(other), update: nil)
        await session.flush()
        XCTAssertEqual(session.changes, [])
        let gone = await transaction("Parkir")
        XCTAssertNil(gone)
    }
}
