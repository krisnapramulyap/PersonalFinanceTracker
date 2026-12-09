import Network
import SwiftUI

@main
enum Launcher {
    static func main() {
        // Sebelum UI dibuat, agar berlaku sejak pembukaan pertama.
        AppLanguage.applyDefault()
        SmartFinanceTrackerApp.main()
    }
}

struct SmartFinanceTrackerApp: App {
    @State private var session = Session.live
    @State private var lock = AppLock()

    init() {
        Privacy.shared.onHide = { WidgetStore.shared?.clear() }
    }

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
    @AppStorage(Appearance.key) private var appearance = Appearance.system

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
        .preferredColorScheme(appearance.colorScheme)
        .onOpenURL { url in
            if let action = AppAction(url: url) { AppRouter.shared.pending = action }
        }
        .opacity(isShielded ? 0 : 1)
        .onChange(of: isShielded, initial: true) { shield.update(visible: isShielded, lock: lock) }
        .onChange(of: scenePhase, initial: true) {
            Task { await lock.sceneChanged(to: scenePhase) }
            if scenePhase == .active { Task { await refresh() } }
        }
        // Kirim antrean begitu jaringan pulih saat aplikasi sedang terbuka.
        .task {
            var wasDisconnected = false
            for await path in NWPathMonitor() {
                if path.status != .satisfied {
                    wasDisconnected = true
                } else if wasDisconnected {
                    wasDisconnected = false
                    await refresh()
                }
            }
        }
        .onChange(of: session.isSignedIn) {
            if !session.isSignedIn { lock.reset() }
        }
    }

    /// Saat aplikasi aktif: kirim antrean, lalu selaraskan pengingat. Tidak ada janji kerja di latar.
    private func refresh() async {
        guard session.isSignedIn else { return }
        await session.identify()
        await session.adoptServerAIKey()
        await session.flush()
        await session.sync()
        await DueReminders.reschedule(session)
        await DueReminders.rescheduleUncategorized(session)
    }
}

struct MainTabView: View {
    @Environment(Session.self) private var session
    @State private var router = AppRouter.shared
    @State private var tab = 0
    @State private var action: AppAction?
    @State private var shared: SharedInbox.Item?
    @State private var openedShare: SharedInbox.Item?
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        TabView(selection: $tab) {
            OverviewView()
                .tag(0)
                .tabItem { Label("Ringkasan", systemImage: "house") }
            TransactionsView()
                .tag(1)
                .tabItem { Label("Transaksi", systemImage: "arrow.left.arrow.right") }
            AccountsView()
                .tag(2)
                .tabItem { Label("Rekening", systemImage: "wallet.bifold") }
            PlanningView()
                .tag(3)
                .tabItem { Label("Rencana", systemImage: "target") }
            MoreView()
                .tag(4)
                .tabItem { Label("Lainnya", systemImage: "ellipsis") }
        }
        .sidebarOnPad()
        .sensoryFeedback(.success, trigger: session.savedCount)
        .onChange(of: router.pending, initial: true) {
            guard let next = router.pending else { return }
            router.pending = nil
            switch next {
            case .dashboard: tab = 0
            case .shared: if shared == nil { shared = session.inbox?.next }
            default: action = next
            }
        }
        // Kiriman dari menu Bagikan: dibuka sebagai draf, dibuang setelah layarnya ditutup.
        .onChange(of: scenePhase, initial: true) {
            if scenePhase == .active, action == nil, shared == nil { shared = session.inbox?.next }
        }
        .sheet(item: $shared, onDismiss: {
            if let openedShare { session.inbox?.remove(openedShare) }
            openedShare = nil
        }) { item in
            Group {
                switch item {
                case .image(let url): ReceiptScanView(initialImage: UIImage(contentsOfFile: url.path))
                case .text(let url): SmartInputView(initialText: (try? String(contentsOf: url, encoding: .utf8)) ?? "")
                }
            }
            .onAppear { openedShare = item }
        }
        .sheet(item: $action) { action in
            switch action {
            case .expense: EntryFormView()
            case .income: EntryFormView(preset: EntryPreset(kind: "income"))
            case .sentence: SmartInputView()
            case .receipt: ReceiptScanView()
            case .dashboard, .shared: EmptyView()
            }
        }
    }
}

private extension View {
    /// iPad (iPadOS 18+) memakai bilah samping; iPhone tetap tab bawah.
    @ViewBuilder func sidebarOnPad() -> some View {
        if #available(iOS 18.0, *) { tabViewStyle(.sidebarAdaptable) } else { self }
    }
}
