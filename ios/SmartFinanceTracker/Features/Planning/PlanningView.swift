import SwiftUI

struct PlanningView: View {
    @Environment(Session.self) private var session
    @State private var unread = 0

    var body: some View {
        NavigationStack {
            List {
                Section {
                    link("Anggaran", "chart.pie") { BudgetView() }
                    link("Target tabungan", "banknote") { SavingsView() }
                    link("Utang & piutang", "person.2") { DebtsView() }
                    link("Tagihan", "doc.text") { RecurringView(kind: .bill) }
                    link("Langganan", "repeat") { RecurringView(kind: .subscription) }
                    link("Investasi", "chart.line.uptrend.xyaxis") { PortfolioView() }
                }
                Section {
                    link("Laporan", "chart.bar") { ReportView() }
                    NavigationLink {
                        RemindersView()
                    } label: {
                        Label("Pengingat", systemImage: "bell").badge(unread)
                    }
                }
            }
            .navigationTitle("Rencana")
            .screenStyle()
            .task(id: session.dataVersion) {
                let list: ReminderList? = try? await session.call("GET", "reminders")
                unread = list?.unread ?? 0
            }
        }
    }

    private func link(_ title: String, _ icon: String, @ViewBuilder to: @escaping () -> some View) -> some View {
        NavigationLink {
            to()
        } label: {
            Label(title, systemImage: icon)
        }
    }
}
