import SwiftUI

struct PlanningView: View {
    @Environment(Session.self) private var session
    @State private var unread = 0
    @State private var tracking = TrackingState()

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if tracking.shows("budgets") { link("Anggaran", "chart.pie") { BudgetView() } }
                    if tracking.shows("savings") { link("Target tabungan", "banknote") { SavingsView() } }
                    if tracking.shows("debts") { link("Utang & piutang", "person.2") { DebtsView() } }
                    if tracking.shows("bills") { link("Tagihan", "doc.text") { RecurringView(kind: .bill) } }
                    if tracking.shows("subscriptions") { link("Langganan", "repeat") { RecurringView(kind: .subscription) } }
                    if tracking.shows("investments") { link("Investasi", "chart.line.uptrend.xyaxis") { PortfolioView() } }
                }
                Section {
                    if tracking.shows("reports") { link("Laporan", "chart.bar") { ReportView() } }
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
                tracking = await TrackingState.load(session)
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
