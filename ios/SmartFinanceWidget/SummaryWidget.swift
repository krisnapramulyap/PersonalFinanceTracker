import SwiftUI
import WidgetKit

/// Saldo likuid dan pengeluaran bulan ini, dari salinan terakhir yang ditulis aplikasi.
struct SummaryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetStore.kind, provider: SummaryProvider()) { entry in
            SummaryView(entry: entry)
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Ringkasan")
        .description("Saldo likuid dan pengeluaran bulan ini. Aktifkan angkanya di Lainnya.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct SummaryEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot?
}

private struct SummaryProvider: TimelineProvider {
    func placeholder(in context: Context) -> SummaryEntry { SummaryEntry(date: .now, snapshot: nil) }

    func getSnapshot(in context: Context, completion: @escaping (SummaryEntry) -> Void) {
        completion(SummaryEntry(date: .now, snapshot: WidgetStore.shared?.snapshot))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SummaryEntry>) -> Void) {
        let snapshot = WidgetStore.shared?.snapshot
        var entries = [SummaryEntry(date: .now, snapshot: snapshot)]
        // Entri kedua di akhir periode agar angka lama tidak lagi disebut periode berjalan.
        if let next = snapshot?.periodEnd ?? Calendar.current.dateInterval(of: .month, for: .now)?.end, next > .now {
            entries.append(SummaryEntry(date: next, snapshot: snapshot))
        }
        completion(Timeline(entries: entries, policy: .never))
    }
}

private struct SummaryView: View {
    let entry: SummaryEntry

    var body: some View {
        if let snapshot = entry.snapshot {
            VStack(alignment: .leading, spacing: 4) {
                Text(snapshot.space).font(.caption2).foregroundStyle(.secondary)
                figure("Saldo likuid", snapshot.balance)
                if snapshot.isCurrentPeriod(now: entry.date) {
                    figure(snapshot.periodEnd == nil ? "Keluar bulan ini" : "Keluar periode ini", snapshot.expense)
                }
                Spacer(minLength: 0)
                Text("Per \(snapshot.updatedAt, format: .dateTime.day().month().hour().minute())")
                    .font(.caption2).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .privacySensitive()
        } else {
            Text("Aktifkan angka di Lainnya, lalu buka Ringkasan.")
                .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }
    }

    private func figure(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
        }
    }
}
