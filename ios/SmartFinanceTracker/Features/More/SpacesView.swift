import SwiftUI

/// Kelola ruang keuangan: buat, terima undangan, atur anggota. Server yang memeriksa hak pemilik.
struct SpacesView: View {
    @Environment(Session.self) private var session
    @State private var state: WorkspaceState?
    @State private var message: String?
    @State private var isAdding = false

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let invitations = state?.invitations, !invitations.isEmpty {
                Section("Undangan untuk Anda") {
                    ForEach(invitations) { invitation in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(invitation.workspaceName)
                            Text("Dari \(invitation.ownerName)").font(.footnote).foregroundStyle(.secondary)
                            HStack {
                                Button("Terima") { Task { await respond(invitation, accept: true) } }
                                    .buttonStyle(.borderedProminent)
                                Button("Tolak", role: .destructive) { Task { await respond(invitation, accept: false) } }
                                    .buttonStyle(.bordered)
                            }
                        }
                    }
                }
            }
            if let state {
                Section {
                    ForEach(state.list) { workspace in
                        if workspace.kind == "personal" || workspace.legacy == true {
                            row(workspace, state)
                        } else {
                            NavigationLink { SpaceDetailView(workspace: workspace, isActive: workspace.id == state.active.id) } label: {
                                row(workspace, state)
                            }
                        }
                    }
                } footer: {
                    Text("Pindah ruang lewat tombol di Ringkasan. Akun gabungan lama diatur di web.")
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Ruang keuangan")
        .screenStyle()
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
        .toolbar {
            Button("Buat ruang", systemImage: "plus") { isAdding = true }
        }
        .sheet(isPresented: $isAdding) { NewSpaceView() }
    }

    private func row(_ workspace: Workspace, _ state: WorkspaceState) -> some View {
        HStack {
            Label {
                VStack(alignment: .leading) {
                    Text(workspace.title)
                    if workspace.kind != "personal" {
                        Text(workspace.isOwner ? "Pemilik" : "Anggota · milik \(workspace.ownerName ?? "")")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
            } icon: {
                Image(systemName: workspace.icon)
            }
            if workspace.id == state.active.id {
                Spacer()
                Text("Aktif").font(.footnote).foregroundStyle(.secondary)
            }
        }
    }

    private func load() async {
        do {
            state = try await session.call("GET", "workspaces")
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func respond(_ invitation: Invitation, accept: Bool) async {
        do {
            let _: OKResponse = try await session.call("POST", "workspaces/\(invitation.workspaceId)/respond",
                                                       body: ["action": accept ? "accept" : "decline"])
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct NewSpaceView: View {
    @Environment(Session.self) private var session
    @State private var name = ""
    @State private var kind = "shared"

    var body: some View {
        PlanForm(title: String(localized: "Ruang baru"), canSave: !trimmed.isEmpty) {
            let _: OKResponse = try await session.call("POST", "workspaces", body: ["name": trimmed, "kind": kind])
        } fields: {
            TextField("Nama ruang", text: $name)
            Picker("Jenis", selection: $kind) {
                Text("Bersama").tag("shared")
                Text("Bisnis").tag("business")
            }
        }
    }

    private var trimmed: String { String(name.trimmingCharacters(in: .whitespaces).prefix(60)) }
}

private struct SpaceDetailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let workspace: Workspace
    let isActive: Bool

    @State private var members: [Member]?
    @State private var message: String?
    @State private var name = ""
    @State private var typedName = ""
    @State private var isInviting = false
    @State private var isRenaming = false
    @State private var isDeleting = false
    @State private var isLeaving = false
    @State private var currentName: String?

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            Section("Anggota") {
                if let members {
                    ForEach(members) { member in
                        if workspace.isOwner && member.role == "member" {
                            NavigationLink { MemberView(workspaceId: workspace.id, member: member) } label: { row(member) }
                        } else {
                            row(member)
                        }
                    }
                } else if message == nil {
                    ProgressView()
                }
                if workspace.isOwner {
                    Button("Undang lewat email", systemImage: "person.badge.plus") { isInviting = true }
                }
            }
            Section {
                if workspace.isOwner {
                    Button("Ubah nama") {
                        name = title
                        isRenaming = true
                    }
                    Button("Hapus ruang", role: .destructive) {
                        typedName = ""
                        isDeleting = true
                    }
                } else if let me = members?.first(where: \.isMe) {
                    Button("Keluar dari ruang", role: .destructive) { isLeaving = true }
                        .confirmationDialog("Keluar dari \(title)?", isPresented: $isLeaving, titleVisibility: .visible) {
                            Button("Keluar", role: .destructive) {
                                Task { await remove("DELETE", "/members", ["memberId": me.memberId]) }
                            }
                        }
                }
            }
        }
        .navigationTitle(title)
        .screenStyle()
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
        .sheet(isPresented: $isInviting) { InviteView(workspaceId: workspace.id) }
        .alert("Ubah nama ruang", isPresented: $isRenaming) {
            TextField("Nama", text: $name)
            Button("Simpan") { Task { await rename() } }
            Button("Batal", role: .cancel) {}
        }
        .alert("Hapus \(title)?", isPresented: $isDeleting) {
            TextField("Ketik nama ruang", text: $typedName)
                .textInputAutocapitalization(.never)
            Button("Hapus permanen", role: .destructive) {
                let confirm = typedName
                Task { await remove("DELETE", "", ["confirm": confirm]) }
            }
            Button("Batal", role: .cancel) {}
        } message: {
            Text("Seluruh data ruang ini hilang untuk semua anggota dan tidak bisa dikembalikan. Ketik \"\(title)\" untuk melanjutkan.")
        }
    }

    private var title: String { currentName ?? workspace.name }

    private func row(_ member: Member) -> some View {
        VStack(alignment: .leading) {
            Text(member.isMe ? String(localized: "\(member.name) (Anda)") : member.name)
            Text([member.role == "owner" ? String(localized: "Pemilik") : member.status == "pending" ? String(localized: "Menunggu persetujuan") : String(localized: "Anggota"),
                  member.email].compactMap { $0 }.joined(separator: " · "))
                .font(.footnote).foregroundStyle(.secondary)
        }
    }

    private func load() async {
        do {
            let list: MemberList = try await session.call("GET", "workspaces/\(workspace.id)/members")
            members = list.members
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func rename() async {
        let trimmed = String(name.trimmingCharacters(in: .whitespaces).prefix(60))
        guard !trimmed.isEmpty else { return }
        do {
            let _: OKResponse = try await session.call("PATCH", "workspaces/\(workspace.id)", body: ["name": trimmed])
            currentName = trimmed
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func remove(_ method: String, _ path: String, _ body: [String: String]) async {
        do {
            try await session.removeWorkspace(workspace.id, method: method, path: path, body: body, wasActive: isActive)
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}

private struct InviteView: View {
    @Environment(Session.self) private var session
    let workspaceId: String
    @State private var email = ""
    @State private var permissions: [String: String] = [:]

    var body: some View {
        PlanForm(title: String(localized: "Undang anggota"), canSave: email.contains("@")) {
            let _: OKResponse = try await session.call("POST", "workspaces/\(workspaceId)/members",
                                                       body: Invite(email: email.trimmingCharacters(in: .whitespaces), permissions: permissions))
        } fields: {
            Section {
                TextField("Email akun", text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            } footer: {
                Text("Orangnya harus sudah punya akun, dan baru bisa masuk setelah menerima undangan.")
            }
            PermissionToggles(permissions: $permissions)
        }
    }

    private struct Invite: Encodable {
        let email: String
        let permissions: [String: String]
    }
}

private struct MemberView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let workspaceId: String
    let member: Member

    @State private var permissions: [String: String]
    @State private var message: String?
    @State private var isBusy = false
    @State private var isRemoving = false

    init(workspaceId: String, member: Member) {
        self.workspaceId = workspaceId
        self.member = member
        _permissions = State(initialValue: member.permissions)
    }

    var body: some View {
        Form {
            PermissionToggles(permissions: $permissions)
            if let message {
                Text(message).foregroundStyle(Theme.negative)
            }
            Button(member.status == "pending" ? "Batalkan undangan" : "Keluarkan anggota", role: .destructive) { isRemoving = true }
                .confirmationDialog("Keluarkan \(member.name)?", isPresented: $isRemoving, titleVisibility: .visible) {
                    Button("Keluarkan", role: .destructive) { Task { await send("DELETE", MemberChange(memberId: member.memberId)) } }
                }
        }
        .navigationTitle(member.name)
        .screenStyle()
        .toolbar {
            Button("Simpan") { Task { await send("PATCH", MemberChange(memberId: member.memberId, permissions: permissions)) } }
                .disabled(isBusy || permissions == member.permissions)
        }
    }

    private func send(_ method: String, _ change: MemberChange) async {
        isBusy = true
        defer { isBusy = false }
        do {
            let _: OKResponse = try await session.call(method, "workspaces/\(workspaceId)/members", body: change.body)
            session.dataChanged()
            dismiss()
        } catch {
            message = error.localizedDescription
        }
    }
}

/// Server memakai kunci `memberId` (camelCase); kunci kamus tidak ikut diubah menjadi snake_case.
struct MemberChange {
    let memberId: String
    var permissions: [String: String]? = nil

    var body: [String: JSONValue] {
        var body = ["memberId": JSONValue.text(memberId)]
        if let permissions { body["permissions"] = .map(permissions) }
        return body
    }
}

enum JSONValue: Encodable, Equatable {
    case text(String)
    case map([String: String])

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .text(let value): try container.encode(value)
        case .map(let value): try container.encode(value)
        }
    }
}

private struct PermissionToggles: View {
    @Binding var permissions: [String: String]

    var body: some View {
        Section {
            ForEach(PermissionArea.allCases) { area in
                Toggle(area.title, isOn: Binding(
                    get: { permissions[area.rawValue] != "view" },
                    set: { permissions[area.rawValue] = $0 ? "edit" : "view" }))
            }
        } header: {
            Text("Boleh mengubah")
        } footer: {
            Text("Bila dimatikan, anggota hanya bisa melihat bagian itu.")
        }
    }
}
