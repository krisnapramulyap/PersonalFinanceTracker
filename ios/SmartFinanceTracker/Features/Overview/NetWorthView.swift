import SwiftUI

/// Rincian kekayaan bersih; seluruh angka dihitung server.
struct NetWorthView: View {
    let netWorth: NetWorth

    var body: some View {
        List {
            Section {
                LabeledContent("Kekayaan bersih", value: Format.money(netWorth.netWorth))
            }
            if let assets = netWorth.assets {
                Section("Aset") {
                    LabeledContent("Rekening", value: Format.money(assets.accounts))
                    if let investments = assets.investments {
                        LabeledContent("Investasi", value: Format.money(investments))
                    }
                    LabeledContent("Piutang", value: Format.money(assets.receivables))
                    LabeledContent("Total aset", value: Format.money(assets.total)).bold()
                }
            }
            if let liabilities = netWorth.liabilities {
                Section("Kewajiban") {
                    LabeledContent("Kartu kredit", value: Format.money(liabilities.creditCards))
                    LabeledContent("Utang", value: Format.money(liabilities.borrowed))
                    LabeledContent("Total kewajiban", value: Format.money(liabilities.total)).bold()
                }
            }
        }
        .navigationTitle("Kekayaan bersih")
        .screenStyle()
    }
}
