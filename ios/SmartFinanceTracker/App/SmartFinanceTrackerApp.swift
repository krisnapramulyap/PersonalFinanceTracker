import SwiftUI

@main
struct SmartFinanceTrackerApp: App {
    @State private var session = Session()
    @State private var lock = AppLock()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .environment(lock)
                .tint(Theme.accent)
        }
    }
}

struct RootView: View {
    @Environment(Session.self) private var session
    @Environment(AppLock.self) private var lock
    @Environment(\.scenePhase) private var scenePhase
    @State private var shield = ShieldWindow()

    private var isShielded: Bool { session.isSignedIn && lock.showsShield }

    var body: some View {
        Group {
            if session.isSignedIn {
                MainTabView()
                    .id(session.workspaceVersion)
            } else {
                LoginView()
            }
        }
        .opacity(isShielded ? 0 : 1)
        .onChange(of: isShielded, initial: true) { shield.update(visible: isShielded, lock: lock) }
        .onChange(of: scenePhase, initial: true) {
            Task { await lock.sceneChanged(to: scenePhase) }
        }
        .onChange(of: session.isSignedIn) {
            if !session.isSignedIn { lock.reset() }
        }
    }
}

struct MainTabView: View {
    var body: some View {
        TabView {
            OverviewView()
                .tabItem { Label("Ringkasan", systemImage: "house") }
            TransactionsView()
                .tabItem { Label("Transaksi", systemImage: "arrow.left.arrow.right") }
            AccountsView()
                .tabItem { Label("Rekening", systemImage: "wallet.bifold") }
            PlanningView()
                .tabItem { Label("Rencana", systemImage: "target") }
            MoreView()
                .tabItem { Label("Lainnya", systemImage: "ellipsis") }
        }
    }
}
