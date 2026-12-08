import SwiftUI

struct CategoriesView: View {
    @Environment(Session.self) private var session
    @State private var categories: [Category]?
    @State private var message: String?
    @State private var editing: Category?
    @State private var addingKind: String?
    @State private var name = ""
    @State private var pending: (category: Category, count: Int)?

    var body: some View {
        List {
            if let message {
                ErrorRow(message: message, retry: load)
            }
            if let categories {
                section("Pengeluaran", "expense", categories)
                section("Pemasukan", "income", categories)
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
                Task { await save(editing: target, kind: kind) }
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
            ForEach(all.filter { $0.kind == kind }) { category in
                Button(category.name) {
                    name = category.name
                    editing = category
                }
                .foregroundStyle(.primary)
                .swipeActions {
                    Button("Hapus", systemImage: "trash") { Task { await askDelete(category) } }.tint(.red)
                }
            }
            Button("Tambah kategori", systemImage: "plus") {
                name = ""
                addingKind = kind
            }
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

    private func save(editing: Category?, kind: String?) async {
        let trimmed = String(name.trimmingCharacters(in: .whitespaces).prefix(50))
        guard !trimmed.isEmpty else { return }
        do {
            if let editing {
                let _: OKResponse = try await session.call("PATCH", "categories/\(editing.id)", body: CategoryChange(
                    name: trimmed, icon: editing.icon ?? "circle", color: editing.color ?? "#64748b"))
            } else if let kind {
                let _: OKResponse = try await session.call("POST", "categories", body: NewCategory(name: trimmed, kind: kind))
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
