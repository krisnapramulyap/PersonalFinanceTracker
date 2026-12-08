import SwiftUI

struct CategoriesView: View {
    @Environment(Session.self) private var session
    @State private var categories: [Category]?
    @State private var message: String?
    @State private var editing: Category?
    @State private var addingKind: String?
    @State private var addingParent: String?
    @State private var name = ""
    @State private var pending: (category: Category, count: Int)?

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let categories {
                section(String(localized: "Pengeluaran"), "expense", categories)
                section(String(localized: "Pemasukan"), "income", categories)
                Section {} footer: {
                    Text("Tekan lama sebuah kategori untuk membuat atau memindahkan subkategori.")
                }
            } else if message == nil {
                ProgressView()
            }
        }
        .navigationTitle("Kategori")
        .screenStyle()
        .refreshable { await load() }
        .task(id: session.dataVersion) { await load() }
        .alert(editing == nil ? "Kategori baru" : "Ubah nama kategori",
               isPresented: Binding(get: { editing != nil || addingKind != nil },
                                    set: { if !$0 { editing = nil; addingKind = nil } })) {
            TextField("Nama", text: $name)
            Button("Simpan") {
                let target = editing
                let kind = addingKind
                let parent = addingParent
                Task { await save(editing: target, kind: kind, parent: parent) }
            }
            Button("Batal", role: .cancel) {}
        }
        .alert("Hapus kategori \(pending?.category.name ?? "")?",
               isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } })) {
            Button("Hapus", role: .destructive) {
                if let id = pending?.category.id { Task { await delete(id) } }
            }
            Button("Batal", role: .cancel) {}
        } message: {
            Text("Dipakai \(pending?.count ?? 0) transaksi; transaksi itu menjadi tanpa kategori. Anggaran kategori ini ikut terhapus.")
        }
    }

    private func section(_ title: String, _ kind: String, _ all: [Category]) -> some View {
        Section(title) {
            let categories = all.filter { $0.kind == kind }
            ForEach(categories.arranged) { category in
                Button {
                    name = category.name
                    editing = category
                } label: {
                    Text(category.name).padding(.leading, category.parentId == nil ? 0 : 20)
                }
                .accessibilityLabel(categories.label(category))
                .foregroundStyle(.primary)
                .swipeActions {
                    Button("Hapus", systemImage: "trash") { Task { await askDelete(category) } }.tint(.red)
                }
                .contextMenu { parentMenu(category, in: categories) }
            }
            Button("Tambah kategori", systemImage: "plus") { startAdding(kind, parent: nil) }
        }
    }

    /// Subkategori satu tingkat: induk harus tingkat atas, dan yang punya anak tidak bisa dipindah.
    @ViewBuilder
    private func parentMenu(_ category: Category, in categories: [Category]) -> some View {
        if category.parentId != nil {
            Button("Jadikan kategori utama") { Task { await move(category, to: nil) } }
        } else {
            Button("Tambah subkategori", systemImage: "plus") { startAdding(category.kind, parent: category.id) }
        }
        let targets = categories.filter { $0.parentId == nil && $0.id != category.id && $0.id != category.parentId }
        if !targets.isEmpty && !categories.contains(where: { $0.parentId == category.id }) {
            Menu("Pindahkan ke bawah…") {
                ForEach(targets) { target in
                    Button(target.name) { Task { await move(category, to: target.id) } }
                }
            }
        }
    }

    private func startAdding(_ kind: String, parent: String?) {
        name = ""
        addingParent = parent
        addingKind = kind
    }

    private func move(_ category: Category, to parent: String?) async {
        do {
            let _: OKResponse = try await session.call("PATCH", "categories/\(category.id)", body: CategoryChange(
                name: category.name, icon: category.icon ?? "circle", color: category.color ?? "#64748b",
                parent: .some(parent)))
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func load() async {
        do {
            let reference: ReferenceData = try await session.call("GET", "ref")
            categories = reference.categories
            message = nil
        } catch is CancellationError {
        } catch {
            message = error.localizedDescription
        }
    }

    private func save(editing: Category?, kind: String?, parent: String?) async {
        let trimmed = String(name.trimmingCharacters(in: .whitespaces).prefix(50))
        guard !trimmed.isEmpty else { return }
        do {
            if let editing {
                let _: OKResponse = try await session.call("PATCH", "categories/\(editing.id)", body: CategoryChange(
                    name: trimmed, icon: editing.icon ?? "circle", color: editing.color ?? "#64748b"))
            } else if let kind {
                let _: OKResponse = try await session.call("POST", "categories", body: NewCategory(name: trimmed, kind: kind, parentId: parent))
            }
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }

    private func askDelete(_ category: Category) async {
        do {
            let usage: CategoryUsage = try await session.call("GET", "categories/\(category.id)")
            pending = (category, usage.count)
        } catch {
            message = error.localizedDescription
        }
    }

    private func delete(_ id: String) async {
        do {
            let _: OKResponse = try await session.call("DELETE", "categories/\(id)")
            session.dataChanged()
        } catch {
            message = error.localizedDescription
        }
    }
}
