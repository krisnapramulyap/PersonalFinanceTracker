import Foundation
import Observation

@MainActor
@Observable
final class Session {
    nonisolated static let productionServer = URL(string: "https://personal-finance-tracker-henna-kappa.vercel.app")!

    /// Server produksi. Build Debug boleh diarahkan ke server lain lewat argumen peluncuran `-serverAddress`.
    nonisolated static var defaultServer: URL {
        #if DEBUG
        if let override = UserDefaults.standard.volatileDomain(forName: UserDefaults.argumentDomain)["serverAddress"] as? String,
           let url = APIClient.normalizedServer(override) { return url }
        #endif
        return productionServer
    }

    @ObservationIgnored private let store: CredentialStore
    /// Pengaturan dan kunci Gemini milik pengguna yang sedang masuk.
    @ObservationIgnored let ai: AISettings
    @ObservationIgnored private let urlSession: URLSession
    @ObservationIgnored let server: URL
    /// Hanya satu pembaruan token yang boleh berjalan: memakai refresh token lama mencabut sesi.
    @ObservationIgnored private var refreshTask: Task<Credentials, Error>?

    private(set) var credentials: Credentials?
    /// Transaksi akun ini yang belum terkirim.
    private(set) var pending: [QueuedEntry] = []
    /// Ubah/hapus akun ini yang belum terkirim.
    private(set) var changes: [QueuedChange] = []
    /// Layar sedang menampilkan data tersimpan karena server tidak terjangkau.
    private(set) var isOffline = false
    private(set) var isFlushing = false
    @ObservationIgnored private let offline: OfflineStore
    @ObservationIgnored private let mirror: SyncStore?
    /// Kiriman dari Share Extension yang belum diperiksa.
    let inbox: SharedInbox?
    /// Angka untuk widget; dibuang saat keluar atau ganti ruang.
    let widget: WidgetStore?
    private(set) var isSyncing = false
    private(set) var lastSyncedAt: Date?
    /// Ruang aktif milik sesi perangkat ini; nil bila belum diketahui.
    private(set) var activeWorkspaceId: String?
    /// Dinaikkan hanya saat pengguna sendiri menyimpan sesuatu (umpan balik haptik).
    private(set) var savedCount = 0
    /// Dinaikkan setiap kali data berubah agar layar lain memuat ulang.
    private(set) var dataVersion = 0
    /// Dinaikkan saat ruang keuangan diganti agar semua layar dibuat ulang tanpa sisa data ruang lama.
    private(set) var workspaceVersion = 0
    var notice: String?

    init(store: CredentialStore = KeychainStore(),
         urlSession: URLSession = APIClient.defaultSession,
         server: URL = Session.defaultServer,
         ai: AISettings? = nil,
         offline: OfflineStore = .standard,
         mirror: SyncStore? = nil,
         inbox: SharedInbox? = nil,
         widget: WidgetStore? = nil) {
        self.widget = widget
        self.inbox = inbox
        self.offline = offline
        self.mirror = mirror
        self.ai = ai ?? AISettings()
        self.store = store
        self.urlSession = urlSession
        self.server = server
        credentials = store.load()
        pending = credentials?.userId.map(offline.queue(for:)) ?? []
        changes = credentials?.userId.map(offline.changes(for:)) ?? []
        activeWorkspaceId = offline.cached(key: "workspaces")
            .flatMap { try? JSONCoding.decoder.decode(WorkspaceState.self, from: $0) }?.active.id
    }

    var isSignedIn: Bool { credentials != nil }
    var waitingCount: Int { pending.count + changes.count }

    func signIn(email: String, password: String, deviceName: String) async throws {
        let response: TokenResponse = try await client(token: nil).send(
            "POST", "auth/token",
            body: LoginRequest(email: email, password: password, deviceName: deviceName))
        notice = nil
        adopt(Credentials(accessToken: response.token, refreshToken: response.refreshToken, userId: response.user.id))
        pending = offline.queue(for: response.user.id)
        changes = offline.changes(for: response.user.id)
    }

    /// Daftar akun baru dengan aturan yang sama seperti web, lalu langsung masuk.
    func register(name: String, email: String, password: String, deviceName: String) async throws {
        struct Request: Encodable {
            let name: String
            let email: String
            let password: String
            let noSession: Bool
        }
        let _: OKResponse = try await client(token: nil).send(
            "POST", "auth/register", body: Request(name: name, email: email, password: password, noSession: true))
        try await signIn(email: email, password: password, deviceName: deviceName)
    }

    /// Client ID Google untuk iOS bila server mengaktifkannya; `nil` bila tidak atau server tak terjangkau.
    func googleClientId() async -> String? {
        let providers: AuthProviders? = try? await client(token: nil).send("GET", "auth/providers")
        guard let id = providers?.googleIosClientId, !id.isEmpty else { return nil }
        return id
    }

    /// Menukar kode dari Google dengan sesi perangkat.
    func signIn(google: GoogleSignIn, code: String, deviceName: String) async throws {
        let tokens: GoogleSignIn.Tokens = try await client(token: nil).send(
            "POST", "auth/google/native",
            body: GoogleSignIn.Exchange(code: code, codeVerifier: google.verifier, nonce: google.nonce, deviceName: deviceName))
        notice = nil
        pending = []
        changes = []
        adopt(Credentials(accessToken: tokens.token, refreshToken: tokens.refreshToken))
        await identify()
    }

    /// Apakah server ini menyediakan login web. Server versi lama tidak, dan tombolnya tidak ditampilkan.
    func supportsWebSignIn() async -> Bool {
        let url = server.appending(path: ".well-known/oauth-authorization-server")
        guard let (data, response) = try? await urlSession.data(from: url),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let metadata = try? JSONCoding.decoder.decode(WebSignIn.Metadata.self, from: data) else { return false }
        return metadata.clientId == WebSignIn.clientId
    }

    /// Menukar kode dari login web dengan sesi perangkat.
    func signIn(code: String, verifier: String) async throws {
        let tokens: WebSignIn.Tokens
        do {
            tokens = try await client(token: nil).send(
                "POST", "oauth/token", body: WebSignIn.Exchange(code: code, codeVerifier: verifier))
        } catch APIError.server(let status, _) where status == 400 || status == 401 {
            throw WebSignIn.Failure.rejected
        }
        notice = nil
        pending = []
        changes = []
        adopt(Credentials(accessToken: tokens.accessToken, refreshToken: tokens.refreshToken))
        await identify()
    }

    func signOut() async {
        let _: OKResponse? = try? await call("POST", "auth/logout")
        clear()
        notice = nil
    }

    /// Request terautentikasi dengan jawaban JSON.
    func call<T: Decodable>(_ method: String, _ path: String, query: [String: String] = [:], body: (any Encodable)? = nil) async throws -> T {
        guard method == "GET", body == nil, let key = OfflineStore.cacheKey(path, query: query) else {
            return try await authorized { try await $0.send(method, path, query: query, body: body) }
        }
        do {
            let data = try await raw(method, path, query: query)
            guard let value = try? JSONCoding.decoder.decode(T.self, from: data) else { throw APIError.invalidResponse }
            if isSignedIn { offline.cache(data, key: key) }
            isOffline = false
            return value
        } catch APIError.network(let reason) {
            guard let data = offline.cached(key: key), let value = try? JSONCoding.decoder.decode(T.self, from: data) else {
                throw APIError.network(reason)
            }
            isOffline = true
            return value
        }
    }

    /// Menyimpan transaksi. Bila server tidak terjangkau, masuk antrean (`true`) dan dikirim nanti;
    /// `client_ref` menjamin tidak tercatat ganda walau kiriman pertama sebenarnya sampai.
    func submit(_ entry: EntryRequest) async throws -> Bool {
        do {
            let _: OKResponse = try await call("POST", "entries", body: entry)
            return false
        } catch APIError.network(let reason) {
            guard let user = credentials?.userId else { throw APIError.network(reason) }
            var queue = offline.queue(for: user).filter { $0.id != entry.clientRef }
            queue.append(QueuedEntry(request: entry, createdAt: .now, workspaceId: activeWorkspaceId))
            guard offline.save(queue, for: user) else { throw APIError.network(reason) }
            pending = queue
            isOffline = true
            return true
        }
    }

    /// Mengirim antrean berurutan. Berhenti bila belum tersambung; yang ditolak server tetap disimpan beserta alasannya
    /// dan tidak menahan yang lain (misalnya transaksi milik ruang keuangan yang sedang tidak aktif).
    func flush() async {
        guard !isFlushing, let user = credentials?.userId, !(pending.isEmpty && changes.isEmpty) else { return }
        isFlushing = true
        defer { isFlushing = false }
        var sent = false
        for item in pending {
            guard credentials?.userId == user else { break }
            // Transaksi ruang lain menunggu sampai ruang itu aktif lagi.
            if let space = item.workspaceId, let active = activeWorkspaceId, space != active { continue }
            do {
                let _: OKResponse = try await call("POST", "entries", body: item.request)
                update(user) { $0.removeAll { $0.id == item.id } }
                sent = true
                isOffline = false
            } catch APIError.server(_, let message) {
                update(user) { queue in
                    if let index = queue.firstIndex(where: { $0.id == item.id }) { queue[index].error = message }
                }
            } catch {
                break
            }
        }
        if await sendChanges(user) { sent = true }
        if sent { dataChanged() }
    }

    /// Mengantre ubah (`update`) atau hapus (nil). Satu perubahan per transaksi.
    func queueChange(_ transaction: Transaction, update: TransactionFields?) throws {
        guard let user = credentials?.userId, let base = transaction.fields else {
            throw APIError.network(String(localized: "Perubahan ini butuh koneksi."))
        }
        var queue = offline.changes(for: user).filter { $0.id != transaction.id }
        queue.append(QueuedChange(transactionId: transaction.id, title: transaction.title, base: base,
                                  update: update, workspaceId: activeWorkspaceId))
        guard offline.save(queue, for: user) else { throw APIError.network(String(localized: "Perubahan gagal disimpan di iPhone.")) }
        changes = queue
    }

    func discard(_ change: QueuedChange) {
        guard let user = credentials?.userId else { return }
        updateChanges(user) { $0.removeAll { $0.id == change.id } }
    }

    /// Pengguna memilih tetap menerapkan perubahannya di atas isian server yang sudah ia lihat.
    func overwrite(_ change: QueuedChange) async {
        guard let user = credentials?.userId, let current = change.current else { return }
        updateChanges(user) { queue in
            guard let index = queue.firstIndex(where: { $0.id == change.id }) else { return }
            queue[index].base = current
            queue[index].isConflict = false
            queue[index].current = nil
        }
        await flush()
    }

    /// Setiap perubahan diperiksa terhadap salinan server terbaru sebelum dikirim, karena PATCH mengganti
    /// seluruh isian. Yang sudah berbeda ditahan sebagai bentrok.
    private func sendChanges(_ user: String) async -> Bool {
        let waiting = changes.filter { !$0.isConflict }
        guard !waiting.isEmpty, await sync(), let active = activeWorkspaceId else { return false }
        var sent = false
        for change in waiting {
            guard credentials?.userId == user else { break }
            if let space = change.workspaceId, space != active { continue }
            let path = "transactions/\(change.transactionId)"
            do {
                let server: TransactionVersion
                do {
                    server = try await call("GET", path)
                } catch APIError.server(404, _) {
                    if change.update == nil {
                        updateChanges(user) { $0.removeAll { $0.id == change.id } }
                        sent = true
                    } else {
                        markConflict(user, change.id, current: nil)
                    }
                    continue
                }
                guard let current = mirror?.transactions(scope: "\(user)|\(active)", filter: TransactionFilter())
                    .first(where: { $0.id == change.transactionId })?.fields,
                      current.amount == server.server.amount,
                      (current.description ?? "") == (server.server.description ?? "") else { continue }
                if let update = change.update, current.matches(update) {
                    // Kiriman sebelumnya sudah sampai; hanya jawabannya yang hilang.
                } else if !current.matches(change.base) {
                    markConflict(user, change.id, current: current)
                    continue
                } else if let update = change.update {
                    let _: OKResponse = try await call("PATCH", path, body: TransactionUpdate(
                        accountId: update.accountId, categoryId: update.categoryId ?? "", amount: update.amount,
                        occurredAt: update.occurredAt, description: update.description, note: update.note,
                        paymentMethod: update.paymentMethod, ifVersion: server.version))
                } else {
                    let _: OKResponse = try await call("DELETE", path, query: ["if_version": server.version])
                }
                updateChanges(user) { $0.removeAll { $0.id == change.id } }
                sent = true
            } catch APIError.server(409, _) {
                continue  // berubah di sela pemeriksaan; diperiksa lagi pada pengiriman berikutnya
            } catch APIError.server(_, let message) {
                updateChanges(user) { queue in
                    if let index = queue.firstIndex(where: { $0.id == change.id }) { queue[index].error = message }
                }
            } catch {
                break
            }
        }
        // Salinan lokal disegarkan agar riwayat offline tidak menampilkan isian lama.
        if sent { await sync() }
        return sent
    }

    private func markConflict(_ user: String, _ id: String, current: TransactionFields?) {
        updateChanges(user) { queue in
            guard let index = queue.firstIndex(where: { $0.id == id }) else { return }
            queue[index].isConflict = true
            queue[index].current = current
            queue[index].error = nil
        }
    }

    private func updateChanges(_ user: String, _ change: (inout [QueuedChange]) -> Void) {
        var queue = offline.changes(for: user)
        change(&queue)
        offline.save(queue, for: user)
        if credentials?.userId == user { changes = queue }
    }

    func discard(_ item: QueuedEntry) {
        guard let user = credentials?.userId else { return }
        update(user) { $0.removeAll { $0.id == item.id } }
    }

    /// Sesi dari versi lama belum tahu id akunnya; diambil sekali agar antrean bisa dipakai.
    func identify() async {
        struct Me: Decodable { let id: String }
        guard let current = credentials, current.userId == nil,
              let me: Me = try? await call("GET", "auth/me"), let now = credentials else { return }
        adopt(Credentials(accessToken: now.accessToken, refreshToken: now.refreshToken, userId: me.id))
        pending = offline.queue(for: me.id)
        changes = offline.changes(for: me.id)
    }

    private func update(_ user: String, _ change: (inout [QueuedEntry]) -> Void) {
        var queue = offline.queue(for: user)
        change(&queue)
        offline.save(queue, for: user)
        if credentials?.userId == user { pending = queue }
    }

    func raw(_ method: String, _ path: String, query: [String: String] = [:], upload: (data: Data, type: String)? = nil,
             headers: [String: String] = [:]) async throws -> Data {
        try await authorized { try await $0.raw(method, path, query: query, upload: upload, headers: headers) }
    }

    /// Token akses yang kedaluwarsa diperbarui lalu request diulang sekali
    /// (aman: server menolak 401 sebelum mengubah data apa pun).
    private func authorized<T>(_ operation: (APIClient) async throws -> T) async throws -> T {
        guard let used = credentials else {
            throw APIError.unauthorized(String(localized: "Silakan masuk terlebih dahulu."))
        }
        let fresh: Credentials
        do {
            return try await operation(client(token: used.accessToken))
        } catch APIError.unauthorized(let message) {
            fresh = try await renew(replacing: used, message: message)
        }
        do {
            return try await operation(client(token: fresh.accessToken))
        } catch APIError.unauthorized(let message) {
            end(ifStill: fresh, message: message)
            throw APIError.unauthorized(message)
        }
    }

    func switchWorkspace(to id: String) async throws {
        struct Target: Encodable { let id: String }
        let _: OKResponse = try await call("POST", "workspaces/switch", body: Target(id: id))
        activeWorkspaceId = id
        workspaceChanged()
    }

    /// Menghapus ruang atau keluar darinya. Bila ruang itu sedang aktif, server kembali ke ruang bawaan,
    /// jadi data tersimpan milik ruang itu dibuang dan layar dimuat ulang.
    func removeWorkspace(_ id: String, method: String, path: String, body: [String: String], wasActive: Bool) async throws {
        let _: OKResponse = try await call(method, "workspaces/\(id)\(path)", body: body)
        if wasActive {
            activeWorkspaceId = nil
            workspaceChanged()
        } else {
            dataChanged()
        }
    }

    private func workspaceChanged() {
        offline.clearCache()
        widget?.clear()
        workspaceVersion += 1
    }

    func dataChanged() {
        dataVersion += 1
        savedCount += 1
    }

    /// Menarik perubahan ruang aktif. Gagal diam-diam saat offline: salinan lama dan cursornya tetap utuh.
    @discardableResult
    func sync() async -> Bool {
        guard let mirror, !isSyncing, let user = credentials?.userId else { return false }
        isSyncing = true
        defer { isSyncing = false }
        guard let spaces: WorkspaceState = try? await call("GET", "workspaces"), !isOffline else { return false }
        let active = spaces.active.id
        if let previous = activeWorkspaceId, previous != active {
            // Mis. akses ke ruang dicabut: server sudah memindahkan sesi ke ruang lain.
            workspaceChanged()
        }
        activeWorkspaceId = active
        mirror.keep(scopes: Set(spaces.list.map { "\(user)|\($0.id)" }), user: user)

        let scope = "\(user)|\(active)"
        let version = workspaceVersion
        let state = mirror.state(scope)
        // Server menyarankan sinkronisasi penuh berkala: nomor urut diberikan saat tulis, bukan saat commit.
        let isFull = state.map { Date.now.timeIntervalSince($0.fullSyncAt) > 86_400 } ?? true
        var cursor = isFull ? 0 : max((state?.cursor ?? 0) - 200, 0)
        var changes: [SyncChange] = []
        do {
            while true {
                let page: SyncPage = try await call("GET", "sync", query: ["since": String(cursor), "limit": "1000"])
                changes += page.changes
                guard page.hasMore, page.cursor > cursor else {
                    cursor = page.cursor
                    break
                }
                cursor = page.cursor
            }
            // Ruang atau akun berganti di tengah jalan: halaman yang diterima bisa milik ruang lain.
            guard version == workspaceVersion, credentials?.userId == user else { return false }
            let changed = try mirror.apply(changes, cursor: cursor, scope: scope, replacing: isFull)
            lastSyncedAt = .now
            if changed > 0 && state != nil { dataVersion += 1 }
            return true
        } catch {
            return false
        }
    }

    /// Riwayat dari salinan lokal untuk dipakai saat server tidak terjangkau.
    func localTransactions(_ filter: TransactionFilter) -> [Transaction] {
        guard let user = credentials?.userId, let active = activeWorkspaceId else { return [] }
        return mirror?.transactions(scope: "\(user)|\(active)", filter: filter) ?? []
    }

    private func renew(replacing used: Credentials, message: String) async throws -> Credentials {
        guard let current = credentials else { throw APIError.unauthorized(message) }
        // Request lain sudah lebih dulu memperbarui token.
        if current != used { return current }
        if let refreshTask { return try await refreshTask.value }
        guard let refreshToken = current.refreshToken else {
            end(ifStill: current, message: message)
            throw APIError.unauthorized(message)
        }
        // Task terpisah: pembatalan layar pemanggil tidak boleh memutus rotasi di tengah jalan.
        let task = Task { () throws -> Credentials in
            defer { refreshTask = nil }
            do {
                let response: RefreshResponse = try await client(token: nil)
                    .send("POST", "auth/refresh", body: RefreshRequest(refreshToken: refreshToken))
                guard credentials == current else { throw APIError.unauthorized(message) }
                let next = Credentials(accessToken: response.token, refreshToken: response.refreshToken, userId: current.userId)
                adopt(next)
                return next
            } catch APIError.unauthorized(let reason) {
                end(ifStill: current, message: reason)
                throw APIError.unauthorized(reason)
            }
        }
        refreshTask = task
        return try await task.value
    }

    private func client(token: String?) -> APIClient {
        APIClient(baseURL: server, token: token, urlSession: urlSession)
    }

    private func adopt(_ next: Credentials) {
        store.save(next)
        credentials = next
    }

    private func end(ifStill expected: Credentials, message: String) {
        guard credentials == expected else { return }
        clear()
        notice = message
    }

    private func clear() {
        store.clear()
        // Kunci Gemini milik akun ini tidak boleh terpakai oleh akun berikutnya.
        ai.reset()
        // Antrean disimpan per akun dan hanya bisa dikirim pemiliknya; data baca dan pengingat dibuang.
        offline.clearCache()
        mirror?.clear()
        inbox?.clear()
        widget?.clear()
        lastSyncedAt = nil
        activeWorkspaceId = nil
        DueReminders.cancelAll()
        UserDefaults.standard.removeObject(forKey: DueReminders.dailyKey)
        pending = []
        changes = []
        isOffline = false
        credentials = nil
    }
}
