import SwiftUI

/// Mencatat lewat kalimat, diketik atau diucapkan.
struct SmartInputView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    /// Teks dari menu Bagikan; tetap harus dibaca dan diperiksa pengguna.
    var initialText = ""
    @State private var speech = SpeechRecognizer()
    @State private var text = ""
    @State private var textBeforeSpeaking = ""
    @State private var reference: ReferenceData?
    @State private var drafts: [TransactionDraft] = []
    @State private var isReviewing = false
    @State private var isProcessing = false
    @State private var message: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Contoh: beli nasi goreng 25 ribu pakai BCA", text: $text, axis: .vertical)
                        .lineLimit(4...8)
                        // Koreksi otomatis papan ketik berbahasa lain merusak kata dan nama.
                        .autocorrectionDisabled()
                        .disabled(speech.isListening)
                    Button {
                        if speech.isListening {
                            speech.stop()
                        } else {
                            textBeforeSpeaking = text
                            Task { await speech.start() }
                        }
                    } label: {
                        Label(speech.isListening ? "Berhenti" : "Bicara",
                              systemImage: speech.isListening ? "stop.circle.fill" : "mic")
                    }
                } footer: {
                    Text(String(localized: "Bisa beberapa transaksi sekaligus. ") + (speech.isOnDevice
                         ? String(localized: "Suara diproses di perangkat.")
                         : String(localized: "Suara dapat diproses di server Apple.")))
                }
                if let note = speech.message ?? message {
                    Text(note).font(.footnote).foregroundStyle(Theme.negative)
                }
                Section {
                    Button(isProcessing ? "Membaca…" : "Baca kalimat") { Task { await process() } }
                        .disabled(reference == nil || isProcessing || speech.isListening
                                  || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                } footer: {
                    Text("Anda akan memeriksa hasilnya sebelum disimpan.")
                }
            }
            .screenStyle()
            .navigationTitle("Ketik atau bicara")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
            }
            .navigationDestination(isPresented: $isReviewing) {
                if let reference {
                    DraftReviewView(drafts: drafts, reference: reference) { dismiss() }
                }
            }
            .onChange(of: speech.transcript) {
                guard !speech.transcript.isEmpty else { return }
                text = [textBeforeSpeaking, speech.transcript].filter { !$0.isEmpty }.joined(separator: " ")
            }
            .onDisappear { speech.stop() }
            .task {
                if text.isEmpty { text = initialText }
                await load()
            }
        }
    }

    private func load() async {
        do {
            reference = try await session.call("GET", "ref")
        } catch {
            message = error.localizedDescription
        }
    }

    private func process() async {
        guard let reference else { return }
        isProcessing = true
        defer { isProcessing = false }
        message = nil
        let accounts = reference.accounts.filter(\.active)
        // Parser di perangkat lebih dulu; Gemini hanya cadangan bila tidak ada yang terbaca.
        var items = SmartParser.shared.parse(text, accounts: accounts, categories: reference.categories)
        if items.isEmpty, session.ai.isEnabled {
            do {
                let data = try await GeminiProvider(session: session).parse(
                    text: text, accounts: accounts.map(\.name),
                    categories: reference.categories.map { "\($0.name) (\($0.kind == "income" ? String(localized: "pemasukan") : String(localized: "pengeluaran")))" })
                items = SmartParser.shared.items(fromAI: data, accounts: accounts)
            } catch {
                message = error.localizedDescription
                return
            }
        }
        guard !items.isEmpty else {
            message = String(localized: "Nominal tidak ditemukan. Tulis misalnya “25 ribu”.")
            return
        }
        drafts = TransactionDraft.from(items, reference: reference)
        isReviewing = true
    }
}
