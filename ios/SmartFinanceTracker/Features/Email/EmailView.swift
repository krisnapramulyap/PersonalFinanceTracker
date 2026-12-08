import AuthenticationServices
import SwiftUI

struct EmailView: View {
    @Environment(Session.self) private var session
    @Environment(\.webAuthenticationSession) private var webAuthentication

    @State private var status: EmailStatus?
    @State private var items: [EmailImport] = []
    @State private var reference: ReferenceData?
    @State private var reviewing: EmailImport?
    @State private var message: String?
    @State private var isBusy = false
    @State private var isConfirmingDisconnect = false

    var body: some View {
        List {
            if let message {
                Text(message).font(.footnote)
            }
            if let status {
                connection(status)
                if !items.isEmpty { inbox }
            } else if message == nil {
                ProgressView()
            }
        }
        .screenStyle()
        .navigationTitle("Email bank")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
        .sheet(item: $reviewing, onDismiss: { Task { await load() } }) { item in
            if let reference {
                NavigationStack {
                    DraftReviewView(
                        drafts: [item.draft()], reference: reference,
                        note: "Dari email \(item.bank ?? "bank"). Cocokkan dengan mutasi bila ragu.",
                        onSaved: { draft in await resolve(item, "confirmed", account: draft.accountId) },
                        onFinished: { reviewing = nil })
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) { Button("Batal") { reviewing = nil } }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func connection(_ status: EmailStatus) -> some View {
        Section {
            if !status.available {
                Text("Integrasi Gmail belum diaktifkan di server.")
            } else if !status.connected {
                Button("Sambungkan Gmail", systemImage: "envelope") { Task { await connect() } }
            } else {
                LabeledContent("Akun", value: status.email ?? "-")
                if let last = status.lastSyncAt {
                    LabeledContent("Terakhir diperiksa", value: last.formatted(.relative(presentation: .named).locale(Format.locale)))
                }
                if status.needsReconnect {
                    Button("Sambungkan ulang") { Task { await connect() } }
                } else {
                    Button(isBusy ? "Memeriksa…" : "Periksa email baru", systemImage: "arrow.clockwise") { Task { await sync() } }
                }
            }
            if status.connected {
                Button("Putuskan Gmail", role: .destructive) { isConfirmingDisconnect = true }
                    .confirmationDialog("Putuskan Gmail?", isPresented: $isConfirmingDisconnect, titleVisibility: .visible) {
                        Button("Putuskan", role: .destructive) { Task { await disconnect(deletingData: false) } }
                        Button("Putuskan & hapus hasil bacaan", role: .destructive) { Task { await disconnect(deletingData: true) } }
                    }
            }
        } footer: {
            Text("Hanya izin baca. Yang diambil email dari pengirim bank 30 hari terakhir; isinya tidak disimpan. Tidak ada pemeriksaan otomatis di latar belakang.")
        }
        .disabled(isBusy)
    }

    private var inbox: some View {
        Section {
            ForEach(items) { item in
                Button { reviewing = item } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).foregroundStyle(Color.primary).lineLimit(1)
                            Text([item.bank, item.last4.map { "•••• \($0)" }, item.occurredAt.map { $0.formatted(.dateTime.day().month().locale(Format.locale)) }]
                                .compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                            if let warning = item.warning {
                                Text(warning).font(.caption).foregroundStyle(Theme.warning)
                            }
                        }
                        Spacer()
                        Text(item.amount.map(Format.money) ?? "—").monospacedDigit().foregroundStyle(Color.primary)
                    }
                }
                .disabled(reference == nil)
                .swipeActions {
                    Button("Abaikan") { Task { await resolve(item, "ignored"); await load() } }
                }
            }
        } header: {
            Text("Perlu diperiksa")
        } footer: {
            Text("Tidak ada yang tercatat sebelum Anda menyimpan. Geser untuk mengabaikan.")
        }
    }

    private func load() async {
        do {
            let loaded: EmailStatus = try await session.call("GET", "email-integrations")
            let list: EmailImportList = try await session.call("GET", "email-integrations/imports")
            reference = try await session.call("GET", "ref")
            status = loaded
            items = list.items
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func perform(_ work: () async throws -> String?) async {
        isBusy = true
        message = nil
        defer { isBusy = false }
        do {
            let result = try await work()
            await load()
            message = result
        } catch ASWebAuthenticationSessionError.canceledLogin {
        } catch {
            await load()
            message = error.localizedDescription
        }
    }

    private func connect() async {
        await perform {
            let start: AuthorizationURL = try await session.call("POST", "email-integrations/gmail/start")
            let callback = try await webAuthentication.authenticate(using: start.url, callbackURLScheme: EmailCallback.scheme)
            guard let values = EmailCallback.values(from: callback) else { return "Gmail tidak jadi disambungkan." }
            let _: EmailStatus = try await session.call("POST", "email-integrations/gmail/connect",
                                                        body: ConnectRequest(code: values.code, state: values.state))
            return "Gmail tersambung. Tekan Periksa email baru."
        }
    }

    private func sync() async {
        await perform {
            let result: SyncResult = try await session.call("POST", "email-integrations/gmail/sync")
            let found = result.added == 0 ? "Tidak ada transaksi baru." : "\(result.added) transaksi baru untuk diperiksa."
            return result.more ? found + " Masih ada email lain; periksa sekali lagi." : found
        }
    }

    private func disconnect(deletingData: Bool) async {
        await perform {
            let result: DisconnectResult = try await session.call("DELETE", "email-integrations/gmail",
                                                                  query: deletingData ? ["data": "1"] : [:])
            return result.revoked ? "Gmail diputus."
                : "Diputus di aplikasi. Cabut juga izinnya di myaccount.google.com → Keamanan."
        }
    }

    private func resolve(_ item: EmailImport, _ status: String, account: String? = nil) async {
        do {
            let _: OKResponse = try await session.call("PATCH", "email-integrations/imports/\(item.id)",
                                                       body: ResolveRequest(status: status, accountId: account))
        } catch {
            message = error.localizedDescription
        }
    }

    private struct AuthorizationURL: Decodable { let url: URL }
    private struct ConnectRequest: Encodable { let code: String; let state: String }
    private struct SyncResult: Decodable { let added: Int; let more: Bool }
    private struct DisconnectResult: Decodable { let revoked: Bool }
    private struct ResolveRequest: Encodable { let status: String; let accountId: String? }
}
