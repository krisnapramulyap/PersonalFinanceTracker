import SwiftUI
import UserNotifications

struct MoreView: View {
    @Environment(Session.self) private var session
    @Environment(AppLock.self) private var lock
    @State private var message: String?
    @State private var isConfirmingSignOut = false
    @AppStorage(DueReminders.enabledKey) private var reminds = false
    @AppStorage(DueReminders.detailsKey) private var showsDetails = false
    @State private var reminderMessage: String?
    @AppStorage(DueReminders.dailyKey) private var remindsDaily = false
    @AppStorage(DueReminders.uncategorizedKey) private var remindsUncategorized = false
    @State private var tracking = TrackingState()
    @AppStorage(Appearance.key) private var appearance = Appearance.system
    @State private var language = AppLanguage.selected()
    @AppStorage(WidgetStore.optInKey) private var widgetShowsAmounts = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    NavigationLink("Ruang keuangan") { SpacesView() }
                    NavigationLink("Kategori") { CategoriesView() }
                    NavigationLink("Aturan otomatis") { RulesView() }
                    NavigationLink("Wawasan") { InsightsView() }
                    NavigationLink("Impor & cadangan") { DataView() }
                    if tracking.shows("inbox") { NavigationLink("Kotak masuk bank") { EmailView() } }
                    NavigationLink("Catat otomatis") { CaptureGuideView() }
                    NavigationLink {
                        PendingView()
                    } label: {
                        Text("Menunggu dikirim").badge(session.waitingCount)
                    }
                    Button { Task { await session.sync() } } label: {
                        LabeledContent("Sinkronkan sekarang", value: syncStatus)
                    }
                    .disabled(session.isSyncing)
                }
                Section {
                    Toggle("Ingatkan jatuh tempo", isOn: Binding(
                        get: { reminds },
                        set: { value in Task { await setReminders(value) } }))
                    if reminds {
                        Toggle("Tampilkan nama di layar kunci", isOn: $showsDetails)
                            .onChange(of: showsDetails) { Task { await DueReminders.reschedule(session) } }
                    }
                    Toggle("Ingatkan mencatat tiap malam", isOn: Binding(
                        get: { remindsDaily },
                        set: { value in Task { await setDaily(value) } }))
                    Toggle("Ingatkan transaksi tanpa kategori", isOn: Binding(
                        get: { remindsUncategorized },
                        set: { value in Task { await setUncategorized(value) } }))
                    if let reminderMessage {
                        Text(reminderMessage).font(.footnote).foregroundStyle(Theme.negative)
                    }
                } header: {
                    Text("Pengingat")
                } footer: {
                    Text("Tagihan, langganan, utang, dan kartu kredit; pukul 09.00 WIB sehari sebelum dan pada harinya. Jadwal diperbarui saat aplikasi dibuka. Pengingat mencatat pukul 20.00. Pengingat kategori pukul 19.00 hanya bila ada transaksi tanpa kategori.")
                }
                Section("AI") {
                    if tracking.shows("assistant") { NavigationLink("Asisten keuangan") { AssistantView() } }
                    NavigationLink("AI (Gemini)") { AISettingsView() }
                }
                Section {
                    Picker("Bahasa", selection: $language) {
                        ForEach(AppLanguage.allCases) { Text($0.title).tag($0) }
                    }
                    .onChange(of: language) { AppLanguage.select(language) }
                } footer: {
                    if language != AppLanguage.current {
                        Text("Tutup aplikasi lalu buka lagi untuk mengganti bahasa.")
                    }
                }
                Section("Tampilan") {
                    NavigationLink("Mode pelacakan") { TrackingView() }
                    Picker("Mode", selection: $appearance) {
                        ForEach(Appearance.allCases) { Text($0.title).tag($0) }
                    }
                    Toggle("Sembunyikan saldo", isOn: Binding(
                        get: { Privacy.shared.hidesAmounts },
                        set: { Privacy.shared.hidesAmounts = $0 }))
                }
                Section {
                    Toggle("Tampilkan angka di widget", isOn: $widgetShowsAmounts)
                        .onChange(of: widgetShowsAmounts) { if !widgetShowsAmounts { session.widget?.clear() } }
                } footer: {
                    Text("Saldo likuid dan pengeluaran periode berjalan terlihat di layar utama tanpa membuka kunci aplikasi. Terisi saat Ringkasan dibuka; kosong bila saldo disembunyikan.")
                }
                Section("Keamanan") {
                    Toggle("Kunci dengan Face ID / kode sandi", isOn: Binding(
                        get: { lock.isEnabled },
                        set: { value in Task { message = await lock.setEnabled(value) } }))
                    if let message {
                        Text(message).font(.footnote).foregroundStyle(Theme.negative)
                    }
                    NavigationLink("Perangkat & sesi") { DevicesView() }
                }
                Button("Keluar", role: .destructive) { isConfirmingSignOut = true }
                    .confirmationDialog("Keluar dari akun?", isPresented: $isConfirmingSignOut, titleVisibility: .visible) {
                        Button("Keluar", role: .destructive) { Task { await session.signOut() } }
                    } message: {
                        if session.waitingCount > 0 {
                            Text("\(session.waitingCount) perubahan belum terkirim. Tetap tersimpan di iPhone ini dan dikirim saat akun ini masuk lagi.")
                        }
                    }
            }
            .navigationTitle("Lainnya")
            .task(id: session.dataVersion) { tracking = await TrackingState.load(session) }
            .screenStyle()
        }
    }

    private var syncStatus: String {
        if session.isSyncing { return String(localized: "Menyinkronkan…") }
        guard let date = session.lastSyncedAt else { return String(localized: "Belum") }
        return date.formatted(Date.FormatStyle(date: .omitted, time: .shortened).locale(Format.dateLocale))
    }

    private func setDaily(_ value: Bool) async {
        reminderMessage = nil
        let center = UNUserNotificationCenter.current()
        guard value else {
            remindsDaily = false
            center.removePendingNotificationRequests(withIdentifiers: [DueReminders.dailyId])
            return
        }
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else {
            reminderMessage = String(localized: "Notifikasi belum diizinkan. Aktifkan di Pengaturan iPhone.")
            return
        }
        try? await center.add(DueReminders.dailyRequest())
        remindsDaily = true
    }

    private func setUncategorized(_ value: Bool) async {
        reminderMessage = nil
        guard value else {
            remindsUncategorized = false
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [DueReminders.uncategorizedId])
            return
        }
        guard (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) == true else {
            reminderMessage = String(localized: "Notifikasi belum diizinkan. Aktifkan di Pengaturan iPhone.")
            return
        }
        remindsUncategorized = true
        await DueReminders.rescheduleUncategorized(session)
    }

    private func setReminders(_ value: Bool) async {
        reminderMessage = nil
        if value {
            let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false
            guard granted else {
                reminderMessage = String(localized: "Notifikasi belum diizinkan. Aktifkan di Pengaturan iPhone.")
                return
            }
            reminds = true
            await DueReminders.reschedule(session)
        } else {
            reminds = false
            await DueReminders.cancelDue()
        }
    }
}
