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
        activeWorkspaceId = offline.cached(key: "workspaces")
            .flatMap { try? JSONCoding.decoder.decode(WorkspaceState.self, from: $0) }?.active.id
    }

    var isSignedIn: Bool { credentials != nil }

    func signIn(email: String, password: String, deviceName: String) async throws {
        let response: TokenResponse = try await client(token: nil).send(
            "POST", "auth/token",
            body: LoginRequest(email: email, password: password, deviceName: deviceName))
        notice = nil
        adopt(Credentials(accessToken: response.token, refreshToken: response.refreshToken, userId: response.user.id))
        pending = offline.queue(for: response.user.id)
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
        guard !isFlushing, let user = credentials?.userId, !pending.isEmpty else { return }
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
        if sent { dataChanged() }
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
            throw APIError.unauthorized("Silakan masuk terlebih dahulu.")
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
    func sync() async {
        guard let mirror, !isSyncing, let user = credentials?.userId else { return }
        isSyncing = true
        defer { isSyncing = false }
        guard let spaces: WorkspaceState = try? await call("GET", "workspaces"), !isOffline else { return }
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
            guard version == workspaceVersion, credentials?.userId == user else { return }
            let changed = try mirror.apply(changes, cursor: cursor, scope: scope, replacing: isFull)
            lastSyncedAt = .now
            if changed > 0 && state != nil { dataVersion += 1 }
        } catch {
            return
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
        pending = []
        isOffline = false
        credentials = nil
    }
}
