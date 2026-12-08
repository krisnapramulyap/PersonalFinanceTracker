import SwiftUI

struct RemindersView: View {
    @Environment(Session.self) private var session
    @State private var list: ReminderList?
    @State private var message: String?

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let list {
                if list.items.isEmpty {
                    Text("Tidak ada pengingat.").foregroundStyle(Theme.textSecondary)
                }
                ForEach(list.items) { item in
                    Button {
                        if !item.isRead { Task { await markRead(ReadChange(id: item.id)) } }
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.title).bold(!item.isRead)
                            Text(item.message).font(.caption).foregroundStyle(Theme.textSecondary)
                        }
                    }
                    .foregroundStyle(.primary)
                    .accessibilityHint(item.isRead ? "" : "Tandai sudah dibaca")
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Pengingat")
        .screenStyle()
        .toolbar {
            Button("Baca semua") { Task { await markRead(ReadChange(all: true)) } }
                .disabled((list?.unread ?? 0) == 0)
        }
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
    }

    private func load() async {
        do {
            list = try await session.call("GET", "reminders")
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func markRead(_ change: ReadChange) async {
        do {
            let _: OKResponse = try await session.call("POST", "reminders/read", body: change)
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
