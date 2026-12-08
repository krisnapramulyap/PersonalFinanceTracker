import UIKit
import UniformTypeIdentifiers

/// Menerima gambar atau teks, menitipkannya ke aplikasi. Tidak mengirim apa pun ke jaringan dan tidak mencatat transaksi.
final class ShareViewController: UIViewController {
    private let label = UILabel()
    private let button = UIButton(configuration: .filled())

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        label.text = "Menyimpan…"
        label.numberOfLines = 0
        label.textAlignment = .center
        label.font = .preferredFont(forTextStyle: .body)
        label.adjustsFontForContentSizeCategory = true
        button.setTitle("Selesai", for: .normal)
        button.addAction(UIAction { [weak self] _ in
            self?.extensionContext?.completeRequest(returningItems: nil)
        }, for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [label, button])
        stack.axis = .vertical
        stack.spacing = 24
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor, constant: -16),
        ])
        Task { await save() }
    }

    private func save() async {
        do {
            guard let inbox = SharedInbox.shared else { throw SharedInbox.Failure.empty }
            let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
            if let image = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }) {
                try await store(image: image, in: inbox)
            } else if let text = providers.first(where: { $0.canLoadObject(ofClass: String.self) }) {
                try inbox.add(text: try await string(from: text))
            } else {
                throw SharedInbox.Failure.empty
            }
            label.text = "Tersimpan di iPhone.\nBuka Smart Finance untuk memeriksa sebelum dicatat."
        } catch {
            label.text = error.localizedDescription
        }
    }

    /// Berkas disalin tanpa didekode, supaya tidak melewati batas memori ekstensi.
    private func store(image provider: NSItemProvider, in inbox: SharedInbox) async throws {
        try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, Error>) in
            _ = provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
                // Berkas sementara hilang setelah blok ini selesai.
                done.resume(with: Result {
                    guard let url else { throw error ?? SharedInbox.Failure.empty }
                    try inbox.add(imageAt: url)
                })
            }
        }
    }

    private func string(from provider: NSItemProvider) async throws -> String {
        try await withCheckedThrowingContinuation { done in
            _ = provider.loadObject(ofClass: String.self) { value, error in
                if let value { done.resume(returning: value) }
                else { done.resume(throwing: error ?? SharedInbox.Failure.empty) }
            }
        }
    }
}
