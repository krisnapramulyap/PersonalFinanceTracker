import SwiftUI

@main
struct SmartFinanceTrackerApp: App {
    @State private var session = Session()

    var body: some Scene {
        WindowGroup {
            Group {
                if session.isSignedIn {
                    MainTabView()
                        .id(session.workspaceVersion)
                } else {
                    LoginView()
                }
            }
            .environment(session)
        }
    }
}

struct MainTabView: View {
    var body: some View {
        TabView {
            DashboardView()
                .tabItem { Label("Dasbor", systemImage: "house") }
            TransactionsView()
                .tabItem { Label("Transaksi", systemImage: "arrow.left.arrow.right") }
            BudgetsView()
                .tabItem { Label("Anggaran", systemImage: "target") }
            SettingsView()
                .tabItem { Label("Pengaturan", systemImage: "gearshape") }
        }
    }
}
