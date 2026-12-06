import ImageIO
import UIKit

/// Turns a photo into what the relay accepts: a JPEG whose longest side is at most 1024 px (relay `MAX_IMAGE_SIDE`).
/// Redrawing drops the photo's metadata (location, device) and any embedded thumbnail.
enum Snapshot {
    static let maxSide: CGFloat = 1024

    /// The scaled JPEG, or nil for an image with no pixels.
    static func jpeg(from image: UIImage, maxSide: CGFloat = maxSide, quality: CGFloat = 0.72) -> Data? {
        let size = image.size
        guard size.width > 0, size.height > 0 else { return nil }
        let scale = min(1, maxSide / max(size.width, size.height))
        // floor, so rounding can never push a side past the limit
        let target = CGSize(width: max(1, (size.width * scale).rounded(.down)), height: max(1, (size.height * scale).rounded(.down)))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let scaled = UIGraphicsImageRenderer(size: target, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
        return scaled.jpegData(compressionQuality: quality)
    }

    /// A picked photo's encoded bytes -> a preview and the JPEG to send. ImageIO decodes straight to 1024 px, upright,
    /// so a 12 MP photo never sits decoded in memory at full size.
    static func make(fromImageData data: Data) -> (preview: UIImage, jpeg: Data)? {
        guard let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: Int(maxSide),
            kCGImageSourceShouldCacheImmediately: true,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        let preview = UIImage(cgImage: cg)
        guard let jpeg = jpeg(from: preview) else { return nil }
        return (preview, jpeg)
    }
}
