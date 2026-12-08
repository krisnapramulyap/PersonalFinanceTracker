import SwiftUI

/// Jendela terpisah di atas segalanya, sehingga sheet dan dialog ikut tertutup saat terkunci.
@MainActor
final class ShieldWindow {
    private var window: UIWindow?

    func update(visible: Bool, lock: AppLock) {
        guard visible else {
            window?.isHidden = true
            window = nil
            return
        }
        guard window == nil,
              let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        let shield = UIWindow(windowScene: scene)
        shield.windowLevel = .alert + 1
        shield.rootViewController = UIHostingController(rootView: LockView(lock: lock))
        shield.isHidden = false
        window = shield
    }
}

struct LockView: View {
    let lock: AppLock

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            VStack(spacing: 16) {
                Image(systemName: "lock")
                    .font(.largeTitle)
                    .foregroundStyle(Theme.accent)
                    .accessibilityHidden(true)
                Text("Smart Finance terkunci").font(.headline)
                if lock.isLocked {
                    Button("Buka") { Task { await lock.unlock() } }
                        .buttonStyle(.borderedProminent)
                }
            }
        }
        .tint(Theme.accent)
    }
}
