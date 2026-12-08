import UIKit
import Vision

struct OCRFragment {
    let text: String
    /// Koordinat Vision: 0...1, titik nol di kiri bawah.
    let box: CGRect
}

enum ReceiptOCR {
    /// Menyatukan potongan yang sebaris, agar nama barang dan harganya di kolom kanan terbaca sebagai satu baris.
    static func lines(from fragments: [OCRFragment]) -> String {
        var rows: [[OCRFragment]] = []
        for fragment in fragments.sorted(by: { $0.box.midY > $1.box.midY }) {
            if let first = rows.last?.first,
               abs(first.box.midY - fragment.box.midY) < min(first.box.height, fragment.box.height) * 0.6 {
                rows[rows.count - 1].append(fragment)
            } else {
                rows.append([fragment])
            }
        }
        return rows
            .map { $0.sorted { $0.box.minX < $1.box.minX }.map(\.text).joined(separator: " ") }
            .joined(separator: "\n")
    }

    /// Membaca teks di perangkat dengan Vision; foto tidak dikirim ke mana pun.
    static func read(_ images: [UIImage]) async throws -> String {
        try await Task.detached(priority: .userInitiated) {
            try images.map { image in
                guard let cgImage = image.cgImage else { return "" }
                let request = VNRecognizeTextRequest()
                request.recognitionLevel = .accurate
                request.usesLanguageCorrection = false
                try VNImageRequestHandler(cgImage: cgImage, orientation: .init(image.imageOrientation)).perform([request])
                return lines(from: (request.results ?? []).compactMap { observation in
                    observation.topCandidates(1).first.map { OCRFragment(text: $0.string, box: observation.boundingBox) }
                })
            }.joined(separator: "\n")
        }.value
    }
}

private extension CGImagePropertyOrientation {
    init(_ orientation: UIImage.Orientation) {
        self = switch orientation {
        case .up: .up
        case .down: .down
        case .left: .left
        case .right: .right
        case .upMirrored: .upMirrored
        case .downMirrored: .downMirrored
        case .leftMirrored: .leftMirrored
        case .rightMirrored: .rightMirrored
        @unknown default: .up
        }
    }
}
