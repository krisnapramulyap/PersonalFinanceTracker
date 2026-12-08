import SwiftUI
import WidgetKit

@main
struct FinanceWidgets: WidgetBundle {
    var body: some Widget {
        QuickAddWidget()
        SummaryWidget()
    }
}

/// Tombol tambah cepat di layar utama. Tidak menyimpan atau menampilkan data keuangan.
struct QuickAddWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "QuickAdd", provider: Provider()) { _ in
            QuickAddView()
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Tambah cepat")
        .description("Catat transaksi dari layar utama.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

private struct Entry: TimelineEntry { let date: Date }

private struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        completion(Timeline(entries: [Entry(date: .now)], policy: .never))
    }
}

private struct Shortcut: Identifiable {
    let id: String
    let title: String
    let symbol: String
    var url: URL { URL(string: "smartfinancetracker://open/\(id)")! }

    static let all = [
        Shortcut(id: "expense", title: "Keluar", symbol: "minus.circle.fill"),
        Shortcut(id: "income", title: "Masuk", symbol: "plus.circle.fill"),
        Shortcut(id: "sentence", title: "Bicara", symbol: "mic.circle.fill"),
        Shortcut(id: "receipt", title: "Struk", symbol: "doc.viewfinder.fill"),
    ]
}

private struct QuickAddView: View {
    @Environment(\.widgetFamily) private var family

    var body: some View {
        if family == .systemSmall {
            // Widget kecil hanya punya satu sasaran ketuk.
            VStack(spacing: 8) {
                Image(systemName: "plus.circle.fill").font(.system(size: 44)).foregroundStyle(.tint)
                Text("Catat pengeluaran").font(.footnote.weight(.medium)).multilineTextAlignment(.center)
            }
            .widgetURL(Shortcut.all[0].url)
        } else {
            HStack {
                ForEach(Shortcut.all) { item in
                    Link(destination: item.url) {
                        VStack(spacing: 6) {
                            Image(systemName: item.symbol).font(.title).foregroundStyle(.tint)
                            Text(item.title).font(.caption)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
        }
    }
}
