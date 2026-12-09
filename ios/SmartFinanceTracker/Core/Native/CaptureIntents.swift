import AppIntents
import UniformTypeIdentifiers
import UserNotifications

extension Session {
    /// Satu sesi untuk aplikasi dan Pintasan: dua sesi bisa memakai refresh token yang sama dan mencabut login.
    static let live = Session(mirror: SyncStore.standard(), inbox: SharedInbox.shared, widget: WidgetStore.shared)
}

/// Dipakai di otomasi Pintasan "saat menerima notifikasi". Berjalan tanpa membuka aplikasi.
struct CaptureNotificationIntent: AppIntent {
    static var title: LocalizedStringResource = "Catat dari notifikasi"
    static var description = IntentDescription("Memasukkan notifikasi bank ke Kotak masuk untuk diperiksa.")

    @Parameter(title: "Isi notifikasi")
    var text: String

    static var parameterSummary: some ParameterSummary {
        Summary("Catat dari notifikasi \(\.$text)")
    }

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        let session = Session.live
        guard session.isSignedIn else { return .result(dialog: "Masuk dulu di aplikasi Smart Finance.") }
        switch try await NotificationCapture.send(text, session: session) {
        case .added:
            await notify()
            return .result(dialog: "Masuk ke Kotak masuk.")
        case .duplicate:
            return .result(dialog: "Notifikasi ini sudah pernah dimasukkan.")
        case .ignored:
            return .result(dialog: "Bukan notifikasi transaksi.")
        }
    }

    /// Tanpa nominal, karena tampil di layar kunci. Diam bila notifikasi belum diizinkan.
    private func notify() async {
        let content = UNMutableNotificationContent()
        content.body = String(localized: "Ada transaksi baru di Kotak masuk.")
        try? await UNUserNotificationCenter.current().add(
            UNNotificationRequest(identifier: "capture", content: content, trigger: nil))
    }
}

/// Dipasang pada Ketuk Belakang: Pintasan mengambil layar, lalu gambarnya dibuka sebagai draf struk.
struct CaptureScreenshotIntent: AppIntent {
    static var title: LocalizedStringResource = "Catat dari screenshot"
    static var description = IntentDescription("Membaca bukti transfer atau pembayaran dari gambar layar.")
    static var openAppWhenRun = true

    @Parameter(title: "Gambar", supportedTypeIdentifiers: ["public.image"])
    var image: IntentFile

    static var parameterSummary: some ParameterSummary {
        Summary("Catat dari screenshot \(\.$image)")
    }

    @MainActor func perform() async throws -> some IntentResult {
        guard let inbox = Session.live.inbox else { throw SharedInbox.Failure.empty }
        let temporary = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try image.data.write(to: temporary, options: [.atomic, .completeFileProtection])
        defer { try? FileManager.default.removeItem(at: temporary) }
        try inbox.add(imageAt: temporary)
        AppRouter.shared.pending = .shared
        return .result()
    }
}
