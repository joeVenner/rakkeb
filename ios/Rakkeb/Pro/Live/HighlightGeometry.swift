import CoreGraphics
import Foundation

/// Pure geometry for the live highlights. Outlines are kept normalised (0...1, top-left origin) on the camera frame
/// un-mirrored, so the same numbers serve the frame, Vision and any view size.
enum HighlightGeometry {
    /// Most shapes drawn and followed at once: two point tags, a couple of matches each.
    static let maxShapes = 4

    /// Longest phrase shown on a chip, read aloud, or put in the lost note.
    static let maxPhrase = 40

    /// The model's phrase as safe display text: one line, no control or invisible formatting characters (which could
    /// reorder or hide text), short. The model reads a camera scene the person controls, so its words are untrusted.
    static func displayPhrase(_ raw: String) -> String {
        var scalars = String.UnicodeScalarView()
        for scalar in raw.unicodeScalars where scalar.properties.generalCategory != .format {
            // a line break or tab becomes a space, so words stay apart
            scalars.append(CharacterSet.controlCharacters.contains(scalar) ? " " : scalar)
        }
        let text = String(scalars).split(whereSeparator: \.isWhitespace).joined(separator: " ")
        // nothing visible left: a plain word rather than an empty chip
        return text.isEmpty ? "part" : String(text.prefix(maxPhrase))
    }

    /// The relay's outlines in the JPEG's pixels, normalised; empty when the event carries no image size.
    static func normalized(_ highlight: PointHighlight) -> [[[CGPoint]]] {
        guard highlight.width > 0, highlight.height > 0, highlight.width.isFinite, highlight.height.isFinite else { return [] }
        let width = CGFloat(highlight.width), height = CGFloat(highlight.height)
        var objects: [[[CGPoint]]] = []
        for object in highlight.outlines {
            var polygons: [[CGPoint]] = []
            for polygon in object where polygon.count >= 3 && polygon.allSatisfy({ $0.x.isFinite && $0.y.isFinite }) {
                polygons.append(polygon.map { CGPoint(x: $0.x / width, y: $0.y / height) })
            }
            if !polygons.isEmpty { objects.append(polygons) }
        }
        return objects
    }

    /// Where a normalised frame point lands in a view that shows the frame aspect-filled (the preview's gravity).
    /// The front camera's preview is mirrored while the frames are not, so x flips for it.
    static func viewPoint(_ point: CGPoint, frameSize: CGSize, viewSize: CGSize, mirrored: Bool) -> CGPoint {
        guard frameSize.width > 0, frameSize.height > 0 else { return .zero }
        let scale = max(viewSize.width / frameSize.width, viewSize.height / frameSize.height)
        let drawn = CGSize(width: frameSize.width * scale, height: frameSize.height * scale)
        let origin = CGPoint(x: (viewSize.width - drawn.width) / 2, y: (viewSize.height - drawn.height) / 2)
        let x = mirrored ? 1 - point.x : point.x
        return CGPoint(x: origin.x + x * drawn.width, y: origin.y + point.y * drawn.height)
    }

    /// The smallest rectangle around every point; nil when there are none.
    static func bounds(_ polygons: [[CGPoint]]) -> CGRect? {
        let points = polygons.joined()
        guard let first = points.first else { return nil }
        var minX = first.x, maxX = first.x, minY = first.y, maxY = first.y
        for p in points {
            minX = min(minX, p.x); maxX = max(maxX, p.x)
            minY = min(minY, p.y); maxY = max(maxY, p.y)
        }
        return CGRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY)
    }

    /// The share of `rect` that lies inside the frame: how much of a part is still in view.
    static func visibleShare(_ rect: CGRect) -> CGFloat {
        let area = rect.width * rect.height
        guard area > 0 else { return 0 }
        let inside = rect.intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        return inside.isNull ? 0 : inside.width * inside.height / area
    }
}
