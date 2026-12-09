import SwiftUI

private struct IDResponse: Decodable { let id: String }

/// "Investasi apa?": satu formulir per jenis.
struct AddInvestmentView: View {
    @Environment(\.dismiss) private var dismiss
    let accounts: [Portfolio.Account]
    @State private var kind: InvestmentKind?
    @State private var coin: PricedAsset?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(InvestmentKind.allCases) { item in
                        Button { kind = item } label: {
                            HStack(spacing: 12) {
                                Image(systemName: item.symbolName)
                                    .foregroundStyle(Theme.accent)
                                    .frame(width: 28)
                                    .accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(item.title).foregroundStyle(Color.primary)
                                    Text(item.subtitle).font(.caption).foregroundStyle(Theme.textSecondary)
                                }
                            }
                        }
                    }
                } footer: {
                    Text("Sambungan otomatis ke aplikasi lain seperti Bibit belum tersedia. Riwayatnya bisa dibawa lewat Impor CSV.")
                }
            }
            .navigationTitle("Investasi apa?")
            .navigationBarTitleDisplayMode(.inline)
            .screenStyle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
            }
            .navigationDestination(item: $kind) { kind in
                if kind == .crypto {
                    CoinListView(coin: $coin)
                        .navigationDestination(item: $coin) { coin in
                            InvestmentEntryView(kind: .crypto, coin: coin, accounts: accounts, close: { dismiss() })
                        }
                } else {
                    InvestmentEntryView(kind: kind, coin: nil, accounts: accounts, close: { dismiss() })
                }
            }
        }
    }
}

private struct CoinListView: View {
    @Binding var coin: PricedAsset?
    @State private var query = ""

    var body: some View {
        List {
            Section {
                ForEach(PricedAsset.search(query)) { item in
                    Button { coin = item } label: {
                        LabeledContent(item.code, value: item.name)
                    }
                    .foregroundStyle(Color.primary)
                }
            } footer: {
                Text("Harga dalam Rupiah dari Frankfurter, diperbarui harian. Koin di luar daftar ini bisa dicatat lewat Lainnya.")
            }
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: Text("Kode atau nama koin"))
        .autocorrectionDisabled()
        .navigationTitle("Koin kripto")
        .screenStyle()
    }
}

struct InvestmentEntryView: View {
    @Environment(Session.self) private var session
    let kind: InvestmentKind
    let coin: PricedAsset?
    let accounts: [Portfolio.Account]
    let close: () -> Void

    @State private var name = ""
    @State private var quantityText = ""
    @State private var inLots = true
    @State private var isIdx = true
    @State private var goldPricing = GoldPricing.world
    @State private var amount: Decimal?
    @State private var currentValue: Decimal?
    @State private var since = Date.now
    @State private var months = 6
    @State private var rateText = ""
    @State private var taxText = ""
    @State private var rollsOver = false
    @State private var maturity = Format.calendar.date(byAdding: .year, value: 3, to: .now) ?? .now
    @State private var couponDay = 10
    @State private var accountId = ""
    @State private var cashAccountId = ""
    @State private var cashAccounts: [Account] = []

    @State private var createdId: String?
    @State private var clientRef = UUID().uuidString.lowercased()
    @State private var message: String?
    @State private var isBusy = false
    @State private var isUnconfirmed = false

    private var hasUnits: Bool { kind == .gold || kind == .stock || kind == .crypto }
    private var quantity: Decimal? { MoneyText.parse(quantityText) }
    private var rate: Decimal? { MoneyText.parse(rateText) }
    private var tax: Decimal { MoneyText.parse(taxText) ?? (kind == .sbn ? 10 : 20) }

    private var units: Decimal? {
        guard hasUnits, let quantity, quantity > 0 else { return nil }
        return kind == .stock && isIdx && inLots ? quantity * InvestmentMath.lotSize : quantity
    }

    /// nil selama isian belum cukup.
    private var draft: InvestmentDraft? {
        let typed = name.trimmingCharacters(in: .whitespaces)
        guard let amount, amount > 0 else { return nil }
        if hasUnits && units == nil { return nil }
        switch kind {
        case .gold:
            return InvestmentDraft(name: typed.isEmpty ? String(localized: "Emas") : typed, assetType: kind.assetType,
                                   units: units, cost: amount, externalSymbol: goldPricing.code,
                                   priceDivisor: goldPricing.priceDivisor)
        case .crypto:
            guard let coin else { return nil }
            return InvestmentDraft(name: coin.name, assetType: kind.assetType, symbol: coin.code, units: units,
                                   cost: amount, externalSymbol: coin.code, priceDivisor: 1)
        case .stock:
            guard !typed.isEmpty else { return nil }
            return InvestmentDraft(name: typed.uppercased(), assetType: kind.assetType, symbol: String(typed.uppercased().prefix(20)),
                                   units: units, cost: amount, externalSymbol: isIdx ? IdxStock.priceSymbol(typed) : nil)
        case .mutualFund, .other:
            guard !typed.isEmpty else { return nil }
            return InvestmentDraft(name: typed, assetType: kind.assetType, cost: amount, value: currentValue)
        case .deposit:
            guard !typed.isEmpty else { return nil }
            return InvestmentDraft(name: typed, assetType: kind.assetType, cost: amount, note: depositNote)
        case .sbn:
            guard !typed.isEmpty, let rate, rate > 0 else { return nil }
            return InvestmentDraft(name: typed.uppercased(), assetType: kind.assetType, symbol: String(typed.uppercased().prefix(20)),
                                   cost: amount, note: sbnNote(rate))
        }
    }

    private var depositNote: String {
        var parts = [String(localized: "Mulai \(Format.day(since))"),
                     String(localized: "tenor \(months) bulan"),
                     String(localized: "jatuh tempo \(Format.day(InvestmentMath.maturity(from: since, months: months)))")]
        if let rate, rate > 0 { parts.append(String(localized: "bunga \(rateText)% (pajak \(MoneyText.string(tax))%)")) }
        if rollsOver { parts.append(String(localized: "perpanjang otomatis")) }
        return parts.joined(separator: " · ")
    }

    private func sbnNote(_ rate: Decimal) -> String {
        [String(localized: "Setelmen \(Format.day(since))"),
         String(localized: "jatuh tempo \(Format.day(maturity))"),
         String(localized: "kupon \(rateText)% (pajak \(MoneyText.string(tax))%)"),
         String(localized: "kupon tiap tanggal \(couponDay)")].joined(separator: " · ")
    }

    var body: some View {
        Form {
            Group {
                switch kind {
                case .gold: goldFields
                case .crypto: cryptoFields
                case .stock: stockFields
                case .mutualFund, .other: valueFields
                case .deposit: depositFields
                case .sbn: sbnFields
                }
                walletFields
            }
            .disabled(createdId != nil || isUnconfirmed)
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
        }
        .navigationTitle(coin?.code ?? kind.title)
        .navigationBarTitleDisplayMode(.inline)
        .screenStyle()
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Simpan") { Task { await save() } }
                    .disabled(isBusy || draft == nil || (isUnconfirmed && createdId == nil))
            }
        }
        .task {
            if accounts.count == 1 { accountId = accounts[0].id }
            if hasUnits, let reference: ReferenceData = try? await session.call("GET", "ref") {
                cashAccounts = reference.accounts.filter { $0.type != "investment" && $0.type != "credit" }
            }
        }
    }

    // MARK: Isian per jenis

    @ViewBuilder private var goldFields: some View {
        Section {
            TextField("Nama (mis. Emas Antam)", text: $name)
            Picker("Harga mengikuti", selection: $goldPricing) {
                ForEach([GoldPricing.world] + GoldPricing.brands) { Text($0.name).tag($0) }
            }
            NumberRow(title: String(localized: "Berat emas (gram)"), text: $quantityText, decimals: 4)
            AmountEntryRow(title: String(localized: "Modal"), amount: $amount)
            SinceRow(title: String(localized: "Dimiliki sejak"), date: $since)
        } footer: {
            Text(goldPricing.isWorld
                 ? String(localized: "Nilainya mengikuti harga emas dunia per gram, bukan harga jual atau buyback merek tertentu, jadi bisa berbeda.")
                 : String(localized: "Nilainya mengikuti harga buyback pecahan 1 gram merek ini. Aktif bila server sudah dipasangi kunci harga emas; sebelum itu nilainya tetap isian Anda."))
        }
    }

    @ViewBuilder private var cryptoFields: some View {
        Section {
            NumberRow(title: String(localized: "Jumlah \(coin?.code ?? "")"), text: $quantityText, decimals: 8)
            AmountEntryRow(title: String(localized: "Modal"), amount: $amount)
            SinceRow(title: String(localized: "Dimiliki sejak"), date: $since)
        } footer: {
            Text("Harga diambil otomatis setelah disimpan.")
        }
    }

    @ViewBuilder private var stockFields: some View {
        Section {
            Picker("Bursa", selection: $isIdx) {
                Text("Indonesia").tag(true)
                Text("Luar negeri").tag(false)
            }
            .pickerStyle(.segmented)
            TextField("Kode saham, mis. BBCA", text: $name)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
            if isIdx {
                Picker("Satuan", selection: $inLots) {
                    Text("Lot").tag(true)
                    Text("Lembar").tag(false)
                }
                .pickerStyle(.segmented)
            }
            NumberRow(title: String(localized: "Jumlah"), text: $quantityText, decimals: 4)
            AmountEntryRow(title: String(localized: "Total modal"), amount: $amount)
            SinceRow(title: String(localized: "Tanggal beli"), date: $since)
        } footer: {
            VStack(alignment: .leading, spacing: 6) {
                if let units, let amount {
                    Text("\(MoneyText.string(units, decimals: 4)) lembar, rata-rata \(Format.money(InvestmentMath.rounded(amount / units))) per lembar.")
                }
                if isIdx {
                    Text("1 lot = 100 lembar. Harga diambil otomatis bila layanan harga saham di server sudah aktif; bila belum, perbarui sendiri.")
                } else {
                    Text("Isi modal dalam Rupiah. Harga saham luar negeri Anda perbarui sendiri.")
                }
            }
        }
    }

    @ViewBuilder private var valueFields: some View {
        Section {
            TextField(kind == .mutualFund ? String(localized: "Nama reksa dana") : String(localized: "Nama aset"), text: $name)
            AmountEntryRow(title: String(localized: "Modal"), amount: $amount)
            AmountEntryRow(title: String(localized: "Nilai sekarang (opsional)"), amount: $currentValue)
        } footer: {
            Text("Kosongkan nilai sekarang bila sama dengan modal.")
        }
    }

    @ViewBuilder private var depositFields: some View {
        Section {
            TextField("Nama (mis. Deposito BRI)", text: $name)
            AmountEntryRow(title: String(localized: "Pokok"), amount: $amount)
        }
        Section("Tenor") {
            Picker("Tenor", selection: $months) {
                ForEach([1, 3, 6, 12, 24], id: \.self) { Text("\($0) bln").tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
        }
        Section {
            SinceRow(title: String(localized: "Mulai"), date: $since)
            LabeledContent("Jatuh tempo", value: Format.day(InvestmentMath.maturity(from: since, months: months)))
            NumberRow(title: String(localized: "Bunga % setahun"), text: $rateText)
            TaxRow(text: $taxText, standard: 20)
            Toggle("Perpanjang otomatis", isOn: $rollsOver)
        } footer: {
            if let amount, let rate, rate > 0 {
                Text("Perkiraan bunga bersih saat cair \(Format.money(InvestmentMath.netInterest(principal: amount, annualPercent: rate, months: months, taxPercent: tax))). Catat sebagai pemasukan saat benar-benar diterima.")
            } else {
                Text("Bunga dicatat sebagai pemasukan saat benar-benar diterima.")
            }
        }
    }

    @ViewBuilder private var sbnFields: some View {
        Section {
            TextField("Seri, mis. SR021", text: $name)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
            AmountEntryRow(title: String(localized: "Nominal"), amount: $amount)
            NumberRow(title: String(localized: "Kupon % per tahun"), text: $rateText)
        }
        Section {
            SinceRow(title: String(localized: "Setelmen"), date: $since)
            DatePicker("Jatuh tempo", selection: $maturity, in: since..., displayedComponents: .date)
                .environment(\.timeZone, Format.timeZone)
            Picker("Tanggal kupon", selection: $couponDay) {
                ForEach(1...28, id: \.self) { Text("Tiap tanggal \($0)").tag($0) }
            }
            TaxRow(text: $taxText, standard: 10)
        } footer: {
            if let amount, let rate, rate > 0 {
                Text("Perkiraan kupon bersih per bulan \(Format.money(InvestmentMath.netInterest(principal: amount, annualPercent: rate, months: 1, taxPercent: tax))). Catat sebagai pemasukan saat benar-benar diterima.")
            } else {
                Text("Kupon dicatat sebagai pemasukan saat benar-benar diterima.")
            }
        }
    }

    @ViewBuilder private var walletFields: some View {
        Section {
            if accounts.count > 1 {
                Picker("Rekening investasi", selection: $accountId) {
                    Text("Pilih").tag("")
                    ForEach(accounts) { Text($0.name).tag($0.id) }
                }
            }
            if hasUnits {
                Picker("Sumber dana", selection: $cashAccountId) {
                    Text("Sudah ada sebelumnya").tag("")
                    ForEach(cashAccounts) { Text($0.name).tag($0.id) }
                }
            }
        } footer: {
            if !cashAccountId.isEmpty {
                Text("Uang dipindahkan dari rekening ini ke rekening investasi, bukan dicatat sebagai pengeluaran.")
            } else if accounts.isEmpty {
                Text("Saldo rekening lain tidak berubah. Rekening \"Investasi\" dibuat otomatis.")
            } else {
                Text("Saldo rekening lain tidak berubah.")
            }
        }
    }

    // MARK: Simpan

    private func save() async {
        guard let draft else { return }
        if accounts.count > 1 && accountId.isEmpty {
            message = String(localized: "Pilih rekening investasi.")
            return
        }
        isBusy = true
        defer { isBusy = false }
        message = nil
        do {
            if createdId == nil {
                if accountId.isEmpty {
                    let account: IDResponse = try await session.call("POST", "accounts", body: NewAccount(
                        name: String(localized: "Investasi"), type: "investment", initialBalance: 0))
                    accountId = account.id
                }
                let created: IDResponse = try await session.call("POST", "investments", body: draft.holding(accountId: accountId))
                createdId = created.id
                session.dataChanged()
            }
            if let createdId, let trade = draft.firstTrade(since: since, cashAccountId: cashAccountId, clientRef: clientRef) {
                let _: IDResponse = try await session.call("POST", "investments/\(createdId)/trades", body: trade)
            }
            // Harga otomatis hanya pelengkap: gagal pun aset sudah tersimpan dan bisa diperbarui nanti.
            if draft.externalSymbol != nil {
                let _: PriceRefresh? = try? await session.call("POST", "investments/refresh")
            }
            session.dataChanged()
            close()
        } catch {
            isUnconfirmed = (error as? APIError)?.outcomeUnknown != false
            if createdId != nil {
                message = String(localized: "Aset tersimpan, tetapi riwayat belinya belum. Tekan Simpan untuk mencoba lagi.") + " " + error.localizedDescription
            } else if isUnconfirmed {
                message = error.localizedDescription + String(localized: " Belum pasti tersimpan; tutup layar ini dan periksa daftarnya dulu.")
            } else {
                message = error.localizedDescription
            }
        }
    }
}

/// Isian angka dengan judul di kiri, agar tetap jelas setelah diisi.
private struct NumberRow: View {
    let title: String
    @Binding var text: String
    var decimals = 2

    var body: some View {
        LabeledContent(title) {
            MoneyField(title: "0", text: $text, decimals: decimals)
                .multilineTextAlignment(.trailing)
                .accessibilityLabel(title)
        }
    }
}

private struct TaxRow: View {
    @Binding var text: String
    let standard: Int

    var body: some View {
        LabeledContent("Pajak bunga %") {
            MoneyField(title: "\(standard)", text: $text)
                .multilineTextAlignment(.trailing)
                .accessibilityLabel("Pajak bunga %")
        }
    }
}
