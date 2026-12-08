import AuthenticationServices
import SwiftUI

/// Kotak masuk bank: sama dengan "Kotak masuk" di web. Diisi lewat tempel teks atau Gmail.
struct EmailView: View {
    @Environment(Session.self) private var session
    @Environment(\.webAuthenticationSession) private var webAuthentication

    @State private var items: [InboxItem]?
    /// nil bila server belum punya integrasi Gmail.
    @State private var gmail: EmailStatus?
    @State private var reference: ReferenceData?
    @State private var reviewing: InboxItem?
    @State private var pasted = ""
    @State private var message: String?
    @State private var isBusy = false
    @State private var isConfirmingDisconnect = false

    private let memory = BankAccountMemory()

    var body: some View {
        List {
            if let message {
                Text(message).font(.footnote)
            }
            paste
            if let items {
                inbox(items)
            } else if message == nil {
                ProgressView()
            }
            if let gmail, gmail.available || gmail.connected {
                connection(gmail)
            }
        }
        .screenStyle()
        .navigationTitle("Kotak masuk")
        .navigationBarTitleDisplayMode(.inline)
        .scrollDismissesKeyboard(.immediately)
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
        .sheet(item: $reviewing, onDismiss: { Task { await load() } }) { item in
            if let reference {
                NavigationStack {
                    DraftReviewView(
                        drafts: [item.transactionDraft(accountId: memory.suggestion(for: item.draft.bank, in: reference.accounts.filter(\.active)))],
                        reference: reference,
                        note: "Dari notifikasi \(item.draft.bank ?? "bank"). Cocokkan dengan mutasi bila ragu.",
                        onSaved: { memory.remember($0.accountId, for: item.draft.bank) },
                        onFinished: { reviewing = nil })
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) { Button("Batal") { reviewing = nil } }
                    }
                }
            }
        }
    }

    private var paste: some View {
        Section {
            TextField("Tempel isi email atau notifikasi bank", text: $pasted, axis: .vertical)
                .lineLimit(3...8)
                .autocorrectionDisabled()
            Button("Masukkan ke kotak masuk") { Task { await add() } }
                .disabled(isBusy || pasted.trimmingCharacters(in: .whitespacesAndNewlines).count < 10)
        }
    }

    private func inbox(_ all: [InboxItem]) -> some View {
        let pending = all.filter { $0.status == "pending" }
        return Section {
            if pending.isEmpty {
                Text("Tidak ada yang menunggu.").foregroundStyle(Theme.textSecondary)
            }
            ForEach(pending) { item in
                Button { reviewing = item } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).foregroundStyle(Color.primary).lineLimit(1)
                            Text([item.draft.bank, item.date.map { $0.formatted(.dateTime.day().month().locale(Format.locale)) }]
                                .compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                            if item.draft.uncertain == true {
                                Text("Masuk atau keluar belum pasti").font(.caption).foregroundStyle(Theme.warning)
                            }
                        }
                        Spacer()
                        Text(Format.money(item.draft.amount)).monospacedDigit().foregroundStyle(Color.primary)
                    }
                }
                .disabled(reference == nil)
                .swipeActions {
                    Button("Abaikan") { Task { await dismissItem(item) } }
                }
            }
        } header: {
            Text("Perlu diperiksa")
        } footer: {
            Text("Tidak ada yang tercatat sebelum Anda menyimpan. Geser untuk mengabaikan.")
        }
    }

    private func connection(_ status: EmailStatus) -> some View {
        Section {
            if !status.connected {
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
                Button("Putuskan Gmail", role: .destructive) { isConfirmingDisconnect = true }
                    .confirmationDialog("Putuskan Gmail?", isPresented: $isConfirmingDisconnect, titleVisibility: .visible) {
                        Button("Putuskan", role: .destructive) { Task { await disconnect(deletingData: false) } }
                        Button("Putuskan & hapus draf dari Gmail", role: .destructive) { Task { await disconnect(deletingData: true) } }
                    }
            }
        } header: {
            Text("Gmail")
        } footer: {
            Text("Hanya izin baca, untuk email dari pengirim bank 30 hari terakhir; isinya tidak disimpan. Hasilnya masuk ke ruang keuangan yang sedang aktif. Tidak ada pemeriksaan otomatis.")
        }
        .disabled(isBusy)
    }

    private func load() async {
        do {
            let list: InboxList = try await session.call("GET", "inbox")
            reference = try await session.call("GET", "ref")
            items = list.items
            gmail = try? await session.call("GET", "email-integrations")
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

    private func add() async {
        await perform {
            let result: AddResult = try await session.call("POST", "inbox", body: AddRequest(text: pasted))
            pasted = ""
            return result.duplicate ? "Notifikasi ini sudah pernah dimasukkan." : "Masuk ke kotak masuk. Periksa sebelum disimpan."
        }
    }

    private func dismissItem(_ item: InboxItem) async {
        await perform {
            let _: OKResponse = try await session.call("PATCH", "inbox/\(item.id)", body: DismissRequest(status: "dismissed"))
            return nil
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
            var text = result.added == 0 ? "Tidak ada transaksi baru." : "\(result.added) transaksi baru untuk diperiksa."
            if result.unread > 0 { text += " \(result.unread) email tidak terbaca nominalnya; tempel manual bila perlu." }
            if result.more { text += " Masih ada email lain; periksa sekali lagi." }
            return text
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

    private struct AddRequest: Encodable { let text: String }
    private struct AddResult: Decodable { let duplicate: Bool }
    private struct DismissRequest: Encodable { let status: String }
    private struct AuthorizationURL: Decodable { let url: URL }
    private struct ConnectRequest: Encodable { let code: String; let state: String }
    private struct SyncResult: Decodable { let added: Int; let unread: Int; let more: Bool }
    private struct DisconnectResult: Decodable { let revoked: Bool }
}
