import SwiftUI

/// Analisis berbasis aturan dari server (tanpa AI).
struct InsightsView: View {
    @Environment(Session.self) private var session
    @State private var insights: Insights?
    @State private var message: String?

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let insights {
                if insights.insights.isEmpty {
                    Text("Belum cukup data untuk wawasan.").foregroundStyle(.secondary)
                }
                ForEach(insights.insights) { item in
                    VStack(alignment: .leading, spacing: 4) {
                        Label(item.title, systemImage: symbol(item.tone))
                            .font(.headline)
                            .foregroundStyle(color(item.tone))
                        Text(item.detail).font(.subheadline)
                    }
                    .accessibilityElement(children: .combine)
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .screenStyle()
        .navigationTitle("Wawasan")
        .task(id: session.dataVersion) { await load() }
    }

    private func symbol(_ tone: String) -> String {
        switch tone {
        case "bad": "exclamationmark.octagon"
        case "warn": "exclamationmark.triangle"
        case "good": "checkmark.circle"
        default: "info.circle"
        }
    }

    private func color(_ tone: String) -> Color {
        switch tone {
        case "bad": Theme.negative
        case "warn": Theme.warning
        case "good": Theme.positive
        default: Theme.accent
        }
    }

    private func load() async {
        do {
            insights = try await session.call("GET", "insights", query: ["tz": Format.timeZone.identifier])
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }
}
