import UIKit

enum ImageCompression {
    /// JPEG sisi terpanjang 1600 px, di bawah batas unggah server (4 MB). Metadata foto ikut terbuang.
    static func jpeg(from data: Data, maxSide: CGFloat = 1600, limit: Int = 4_000_000) -> Data? {
        guard let image = UIImage(data: data) else { return nil }
        let scale = min(1, maxSide / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        return [0.8, 0.6, 0.4].lazy.compactMap { resized.jpegData(compressionQuality: $0) }.first { $0.count <= limit }
    }
}
