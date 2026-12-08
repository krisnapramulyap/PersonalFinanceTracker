import PhotosUI
import SwiftUI
import VisionKit

struct ReceiptScanView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    /// Foto dari menu Bagikan, langsung dibaca.
    var initialImage: UIImage? = nil
    @State private var readInitial = false
    @State private var picked: PhotosPickerItem?
    @State private var isScanning = false
    @State private var isReading = false
    @State private var reference: ReferenceData?
    @State private var drafts: [TransactionDraft] = []
    @State private var note: String?
    @State private var isReviewing = false
    @State private var message: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if VNDocumentCameraViewController.isSupported {
                        Button { isScanning = true } label: { Label("Pindai dengan kamera", systemImage: "doc.viewfinder") }
                    }
                    PhotosPicker(selection: $picked, matching: .images) {
                        Label("Pilih foto atau tangkapan layar", systemImage: "photo")
                    }
                } footer: {
                    Text(usesAI
                         ? "Foto dikirim ke Gemini dengan kunci Anda. Bila gagal, dibaca di perangkat."
                         : "Foto dibaca di perangkat dan tidak dikirim ke mana pun.")
                }
                .disabled(reference == nil || isReading)
                if isReading {
                    HStack(spacing: 8) { ProgressView(); Text("Membaca struk…") }
                }
                if let message {
                    Text(message).font(.footnote).foregroundStyle(Theme.negative)
                }
            }
            .screenStyle()
            .navigationTitle("Pindai struk")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Batal") { dismiss() } }
            }
            .navigationDestination(isPresented: $isReviewing) {
                if let reference {
                    DraftReviewView(drafts: drafts, reference: reference, note: note) { dismiss() }
                }
            }
            .fullScreenCover(isPresented: $isScanning) {
                DocumentScanner { images in
                    isScanning = false
                    if !images.isEmpty { Task { await read(images) } }
                }
                .ignoresSafeArea()
            }
            .onChange(of: picked) {
                guard let item = picked else { return }
                picked = nil
                Task {
                    guard let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) else {
                        message = String(localized: "Foto tidak bisa dibuka.")
                        return
                    }
                    await read([image])
                }
            }
            .task {
                do { reference = try await session.call("GET", "ref") } catch { message = error.localizedDescription }
                if let initialImage, reference != nil, !readInitial {
                    readInitial = true
                    await read([initialImage])
                }
            }
        }
    }

    private var usesAI: Bool { session.ai.isEnabled && session.ai.sendsPhotos }

    private func read(_ images: [UIImage]) async {
        guard let reference, let first = images.first else { return }
        isReading = true
        defer { isReading = false }
        message = nil
        var receipt: ParsedReceipt?
        var aiProblem: String?
        if usesAI, let jpeg = first.jpegData(compressionQuality: 0.9).flatMap({ ImageCompression.jpeg(from: $0) }) {
            do {
                let data = try await GeminiProvider(session: session).receipt(
                    imageBase64: jpeg.base64EncodedString(),
                    categories: reference.categories.filter { $0.kind == "expense" }.map(\.name))
                receipt = SmartParser.shared.receipt(fromAI: data)
            } catch {
                aiProblem = error.localizedDescription
            }
        }
        let fromAI = receipt != nil
        if receipt == nil {
            do {
                let text = try await ReceiptOCR.read(images)
                receipt = SmartParser.shared.receipt(text)
            } catch {
                message = String(localized: "Struk tidak terbaca. Coba foto yang lebih terang.")
                return
            }
        }
        guard let receipt else {
            message = String(localized: "Struk tidak terbaca. Coba foto yang lebih terang.")
            return
        }
        var notes = [fromAI ? String(localized: "Dibaca oleh Gemini.") : String(localized: "Dibaca di perangkat.")]
        if let aiProblem { notes.append(aiProblem) }
        if receipt.total == nil {
            notes.append(String(localized: "Total tidak ditemukan; isi sendiri."))
        } else if !fromAI, receipt.totalCheck == "guess" {
            notes.append(String(localized: "Total hanya perkiraan; cocokkan dengan struk."))
        }
        note = notes.joined(separator: " ")
        drafts = [TransactionDraft.from(receipt, reference: reference)]
        isReviewing = true
    }
}

private struct DocumentScanner: UIViewControllerRepresentable {
    let onFinish: ([UIImage]) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onFinish: onFinish) }

    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let controller = VNDocumentCameraViewController()
        controller.delegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: VNDocumentCameraViewController, context: Context) {}

    final class Coordinator: NSObject, VNDocumentCameraViewControllerDelegate {
        let onFinish: ([UIImage]) -> Void

        init(onFinish: @escaping ([UIImage]) -> Void) { self.onFinish = onFinish }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
            // Cukup beberapa halaman: satu struk, bukan arsip dokumen.
            onFinish((0..<min(scan.pageCount, 4)).map(scan.imageOfPage(at:)))
        }

        func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) { onFinish([]) }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) { onFinish([]) }
    }
}
