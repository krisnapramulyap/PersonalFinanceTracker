import SwiftUI

/// Kotak masuk bank: sama dengan "Kotak masuk" di web. Diisi lewat tempel teks atau Gmail.
struct EmailView: View {
    @Environment(Session.self) private var session

    @State private var items: [InboxItem]?
    /// nil bila status Gmail belum bisa dibaca.
    @State private var gmail: EmailStatus?
    @State private var reference: ReferenceData?
    @State private var reviewing: InboxItem?
    @State private var pasted = ""
    @State private var message: String?
    @State private var isBusy = false

    private let memory = BankAccountMemory()

    var body: some View {
        List {
            if let message {
                Text(message).font(.footnote)
            }
            paste
            Section {
                NavigationLink("Catat otomatis dari notifikasi") { CaptureGuideView() }
                NavigationLink("Aturan otomatis") { RulesView() }
            }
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
                        drafts: [item.transactionDraft(accountId: memory.suggestion(for: item.draft.bank, in: reference.accounts.filter(\.active)),
                                                      reference: reference)],
                        reference: reference,
                        note: String(localized: "Dari notifikasi \(item.draft.bank ?? "bank"). Cocokkan dengan mutasi bila ragu."),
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
                    AmountRow {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).foregroundStyle(Color.primary).lineLimit(1)
                            Text([item.draft.bank, item.date.map { $0.formatted(.dateTime.day().month().locale(Format.dateLocale)) }]
                                .compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(Theme.textSecondary)
                            if item.draft.uncertain == true {
                                Text("Masuk atau keluar belum pasti").font(.caption).foregroundStyle(Theme.warning)
                            }
                        }
                    } amount: {
                        Text(Format.money(item.draft.amount)).foregroundStyle(Color.primary)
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
        let webPage = session.server.appending(path: "kotak-masuk")
        return Section {
            if status.connected {
                LabeledContent("Akun", value: status.email ?? "-")
                if let last = status.lastSyncAt {
                    LabeledContent("Terakhir diperiksa", value: last.formatted(.relative(presentation: .named).locale(Format.dateLocale)))
                }
                if status.needsReconnect {
                    Link("Sambungkan ulang di web", destination: webPage)
                } else {
                    Button(isBusy ? "Memeriksa…" : "Periksa email baru", systemImage: "arrow.clockwise") { Task { await sync() } }
                    Link("Kelola sambungan di web", destination: webPage)
                }
            } else {
                Link("Sambungkan Gmail di web", destination: webPage)
            }
        } header: {
            Text("Gmail")
        } footer: {
            Text("Hanya izin baca, untuk email transaksi 14 hari terakhir. Menyambungkan dan memutuskan dilakukan di web; pastikan ruang keuangan di web sama dengan di sini.")
        }
        .disabled(isBusy)
    }

    private func load() async {
        do {
            let list: InboxList = try await session.call("GET", "inbox")
            reference = try await session.call("GET", "ref")
            items = list.items
            let connectionStatus: ConnectionStatus? = try? await session.call("GET", "inbox/connect")
            gmail = connectionStatus?.gmail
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
        } catch {
            await load()
            message = error.localizedDescription
        }
    }

    private func add() async {
        await perform {
            let result: AddResult = try await session.call("POST", "inbox", body: AddRequest(text: pasted))
            pasted = ""
            return result.duplicate ? String(localized: "Notifikasi ini sudah pernah dimasukkan.") : String(localized: "Masuk ke kotak masuk. Periksa sebelum disimpan.")
        }
    }

    private func dismissItem(_ item: InboxItem) async {
        await perform {
            let _: OKResponse = try await session.call("PATCH", "inbox/\(item.id)", body: DismissRequest(status: "dismissed"))
            return nil
        }
    }

    private func sync() async {
        await perform {
            let result: SyncResult = try await session.call("POST", "inbox/sync")
            return result.created == 0 ? String(localized: "Tidak ada transaksi baru.") : String(localized: "\(result.created) transaksi baru untuk diperiksa.")
        }
    }

    private struct AddRequest: Encodable { let text: String }
    private struct AddResult: Decodable { let duplicate: Bool }
    private struct DismissRequest: Encodable { let status: String }
    private struct ConnectionStatus: Decodable { let gmail: EmailStatus }
    private struct SyncResult: Decodable { let created: Int }
}
