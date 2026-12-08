import SwiftUI

struct AssistantView: View {
    @Environment(Session.self) private var session
    @State private var question = ""
    @State private var exchanges: [(question: String, answer: String, date: Date)] = []
    @State private var isAsking = false
    @State private var message: String?

    private let examples = [String(localized: "Berapa pengeluaran saya bulan ini?"), String(localized: "Pengeluaran terbesar saya apa?"),
                            String(localized: "Berapa pengeluaran makan dibanding bulan lalu?")]

    var body: some View {
        Form {
            if !session.ai.isEnabled {
                Section {
                    Text("Asisten memakai Gemini dengan kunci Anda sendiri.")
                    NavigationLink("Atur AI (Gemini)") { AISettingsView() }
                }
            } else {
                ForEach(exchanges.indices, id: \.self) { index in
                    Section(exchanges[index].question) {
                        Text(exchanges[index].answer).textSelection(.enabled)
                        Text("Dari data akun Anda per \(exchanges[index].date.formatted(Date.FormatStyle(date: .abbreviated, time: .shortened).locale(Format.dateLocale))). Cek angka penting di Laporan.")
                            .font(.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }
                Section {
                    TextField("Tanyakan tentang keuangan Anda", text: $question, axis: .vertical)
                    Button(isAsking ? "Menjawab…" : "Tanya") { Task { await ask(question) } }
                        .disabled(isAsking || question.trimmingCharacters(in: .whitespacesAndNewlines).count < 2)
                    if let message {
                        Text(message).font(.footnote).foregroundStyle(Theme.negative)
                    }
                } footer: {
                    Text("Asisten hanya membaca. Ia tidak bisa mencatat, mengubah, atau memindahkan uang.")
                }
                if exchanges.isEmpty {
                    Section("Contoh") {
                        ForEach(examples, id: \.self) { example in
                            Button(example) { Task { await ask(example) } }.disabled(isAsking)
                        }
                    }
                }
            }
        }
        .screenStyle()
        .navigationTitle("Asisten")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func ask(_ text: String) async {
        let text = String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(500))
        isAsking = true
        defer { isAsking = false }
        message = nil
        do {
            let answer = try await GeminiProvider(session: session).ask(text)
            exchanges.append((text, answer, .now))
            question = ""
        } catch {
            message = error.localizedDescription
        }
    }
}
