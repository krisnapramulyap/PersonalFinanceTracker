import SwiftUI

private struct IDResponse: Decodable { let id: String }

struct HoldingFormView: View {
    @Environment(Session.self) private var session
    /// Rekening investasi; hanya dipakai saat membuat aset.
    let accounts: [Portfolio.Account]
    let holding: Holding?

    @State private var name = ""
    @State private var assetType = "stock"
    @State private var accountId = ""
    @State private var symbol = ""
    @State private var unitsText = ""
    @State private var costText = ""
    @State private var valueText = ""
    @State private var note = ""

    private var hasTrades: Bool { holding?.hasTrades == true }

    private var canSave: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty
            && (holding != nil || !accountId.isEmpty)
            && (hasTrades || (MoneyText.parse(costText) != nil && MoneyText.parse(valueText) != nil))
    }

    var body: some View {
        PlanForm(title: holding == nil ? String(localized: "Aset baru") : String(localized: "Ubah aset"), canSave: canSave, isRetrySafe: holding != nil) {
            try await save()
        } fields: {
            TextField("Nama", text: $name)
            Picker("Jenis", selection: $assetType) {
                ForEach(AssetType.all, id: \.self) { Text(AssetType.title($0)).tag($0) }
            }
            if holding == nil {
                Picker("Rekening investasi", selection: $accountId) {
                    Text("Pilih").tag("")
                    ForEach(accounts) { Text($0.name).tag($0.id) }
                }
            }
            TextField("Kode (opsional)", text: $symbol)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
            if hasTrades {
                Text("Unit dan modal dihitung dari riwayat beli/jual. Nilai pasar diubah lewat Perbarui harga.")
                    .font(.footnote).foregroundStyle(Theme.textSecondary)
            } else {
                Section {
                    MoneyField(title: String(localized: "Unit (opsional)"), text: $unitsText, decimals: 8)
                    MoneyField(title: String(localized: "Modal (Rp)"), text: $costText)
                    MoneyField(title: String(localized: "Nilai pasar sekarang (Rp)"), text: $valueText)
                } footer: {
                    Text("Mengisi di sini tidak memindahkan uang.")
                }
            }
            TextField("Catatan (opsional)", text: $note, axis: .vertical)
        }
        .task {
            guard let holding else {
                if accounts.count == 1 { accountId = accounts[0].id }
                return
            }
            name = holding.name
            assetType = holding.assetType
            symbol = holding.symbol ?? ""
            unitsText = holding.units.map { MoneyText.string($0, decimals: 8) } ?? ""
            costText = MoneyText.string(holding.costBasis)
            valueText = MoneyText.string(holding.marketValue)
            note = holding.note ?? ""
        }
    }

    private func save() async throws {
        let cleanName = String(name.trimmingCharacters(in: .whitespaces).prefix(80))
        let cleanSymbol = symbol.isEmpty ? nil : String(symbol.prefix(20))
        let cleanNote = note.isEmpty ? nil : String(note.prefix(300))
        let units = MoneyText.parse(unitsText)
        let cost = MoneyText.parse(costText) ?? 0
        let value = MoneyText.parse(valueText) ?? 0
        guard let holding else {
            let _: IDResponse = try await session.call("POST", "investments", body: NewHolding(
                accountId: accountId, name: cleanName, assetType: assetType, symbol: cleanSymbol,
                units: units, costBasis: cost, marketValue: value, note: cleanNote))
            return
        }
        var change = HoldingChange(name: cleanName, assetType: assetType, symbol: cleanSymbol, note: cleanNote)
        if !holding.hasTrades {
            change.units = units
            change.costBasis = cost
            // Tanggal nilai hanya diperbarui bila nilainya memang diubah.
            if value != holding.marketValue {
                change.marketValue = value
                change.valuedAt = Format.isoDay(.now)
            }
        }
        let _: OKResponse = try await session.call("PATCH", "investments/\(holding.id)", body: change)
    }
}

struct TradeFormView: View {
    @Environment(Session.self) private var session
    let holding: Holding

    @State private var type = "buy"
    @State private var unitsText = ""
    @State private var priceText = ""
    @State private var totalText = ""
    @State private var feeText = ""
    @State private var date = Date.now
    @State private var cashAccountId = ""
    @State private var note = ""
    @State private var accounts: [Account] = []
    @State private var clientRef = UUID().uuidString.lowercased()

    private var trade: NewTrade? {
        NewTrade(type: type, units: MoneyText.parse(unitsText), price: MoneyText.parse(priceText),
                 total: MoneyText.parse(totalText), fee: MoneyText.parse(feeText), occurredAt: date,
                 note: note, cashAccountId: cashAccountId, clientRef: clientRef)
    }

    var body: some View {
        PlanForm(title: holding.name, canSave: trade != nil, isRetrySafe: true) {
            guard let trade else { return }
            let _: IDResponse = try await session.call("POST", "investments/\(holding.id)/trades", body: trade)
        } fields: {
            Picker("Jenis", selection: $type) {
                ForEach(["buy", "sell", "dividend"], id: \.self) { Text(Trade.title($0)).tag($0) }
            }
            .pickerStyle(.segmented)
            if type == "dividend" {
                MoneyField(title: String(localized: "Jumlah dividen (Rp)"), text: $totalText)
            } else {
                Section {
                    MoneyField(title: String(localized: "Unit"), text: $unitsText, decimals: 8)
                    MoneyField(title: String(localized: "Harga per unit (Rp)"), text: $priceText, decimals: 4)
                    MoneyField(title: String(localized: "Total (opsional)"), text: $totalText)
                    MoneyField(title: String(localized: "Biaya (opsional)"), text: $feeText)
                } footer: {
                    Text("Total kosong berarti unit × harga.")
                }
            }
            DatePicker("Tanggal", selection: $date, in: ...Date.now)
            Section {
                Picker(type == "buy" ? "Bayar dari" : "Terima di", selection: $cashAccountId) {
                    Text("Tanpa gerakan kas").tag("")
                    ForEach(accounts) { Text($0.name).tag($0.id) }
                }
            } footer: {
                Text(type == "dividend" ? "Dengan rekening dipilih, dividen dicatat sebagai pemasukan."
                                        : "Dengan rekening dipilih, uang dipindahkan sebagai transfer (bukan pengeluaran).")
            }
            if !holding.hasTrades && (holding.units ?? 0) > 0 {
                Text("Aset ini diisi manual. Setelah ada transaksi, unit dan modal dihitung hanya dari riwayat; isian awal tidak ikut. Catat dulu pembelian lamanya (tanpa gerakan kas).")
                    .font(.footnote).foregroundStyle(Theme.warning)
            }
            TextField("Catatan (opsional)", text: $note)
        }
        .task {
            let reference: ReferenceData? = try? await session.call("GET", "ref")
            accounts = (reference?.accounts ?? []).filter { $0.active && $0.type != "credit" && $0.id != holding.accountId }
        }
    }
}

struct PriceFormView: View {
    @Environment(Session.self) private var session
    let holding: Holding

    @State private var priceText = ""
    @State private var date = Date.now

    var body: some View {
        PlanForm(title: String(localized: "Harga \(holding.name)"), canSave: (MoneyText.parse(priceText) ?? 0) > 0, isRetrySafe: true) {
            let _: IDResponse = try await session.call("POST", "investments/\(holding.id)/prices", body: NewPrice(
                price: MoneyText.parse(priceText) ?? 0, asOf: Format.isoDay(date)))
        } fields: {
            Section {
                MoneyField(title: String(localized: "Harga per unit (Rp)"), text: $priceText, decimals: 4)
                DatePicker("Per tanggal", selection: $date, in: ...Date.now, displayedComponents: .date)
                    .environment(\.timeZone, Format.timeZone)
            } footer: {
                Text("Satu harga per tanggal. Harga terbaru menentukan nilai pasar (unit × harga).")
            }
        }
    }
}
