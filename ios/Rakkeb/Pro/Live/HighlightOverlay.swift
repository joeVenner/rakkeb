import SwiftUI

/// The borders over the camera preview: an accent outline with a white halo, so it reads on any surface, a soft fill,
/// and (in the large view) the part's name above it. Draws nothing and takes no touches when there is nothing to show.
struct HighlightOverlay: View {
    let highlights: LiveHighlights
    let isMirrored: Bool
    /// The small tile is too small for labels.
    let showsLabels: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        // read here, outside the Canvas renderer, so observation redraws on every tracker update
        let shapes = highlights.shapes
        let frameSize = highlights.frameSize
        let isMirrored = isMirrored
        let showsLabels = showsLabels
        Canvas { context, size in
            func map(_ point: CGPoint) -> CGPoint {
                HighlightGeometry.viewPoint(point, frameSize: frameSize, viewSize: size, mirrored: isMirrored)
            }
            let line: CGFloat = showsLabels ? 3 : 2
            var labelled = Set<String>()
            for shape in shapes {
                var path = Path()
                for polygon in shape.polygons {
                    path.addLines(polygon.map(map))
                    path.closeSubpath()
                }
                context.fill(path, with: .color(Theme.accent.opacity(0.14)))
                context.stroke(path, with: .color(.white.opacity(0.9)), style: StrokeStyle(lineWidth: line * 2.2, lineJoin: .round))
                context.stroke(path, with: .color(Theme.accent), style: StrokeStyle(lineWidth: line, lineJoin: .round))
                // one label per phrase: five screws do not need five chips
                guard showsLabels, labelled.insert(shape.phrase).inserted,
                      let box = HighlightGeometry.bounds(shape.polygons.map { $0.map(map) }) else { continue }
                drawLabel(shape.phrase, over: box, in: size, context: &context)
            }
        }
        .opacity(highlights.isVisible ? 1 : 0)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.25), value: highlights.isVisible)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    /// A chip centred above the part, or below it when there is no room, kept inside the view.
    private func drawLabel(_ phrase: String, over box: CGRect, in size: CGSize, context: inout GraphicsContext) {
        let text = context.resolve(Text(phrase).font(Theme.text(14, .medium, relativeTo: .footnote)).foregroundStyle(.white))
        let measured = text.measure(in: CGSize(width: max(40, size.width - 32), height: 60))
        let chip = CGSize(width: measured.width + 20, height: measured.height + 10)
        let gap: CGFloat = 8
        var y = box.minY - gap - chip.height
        if y < 8 { y = min(box.maxY + gap, size.height - chip.height - 8) }
        let x = min(max(8, box.midX - chip.width / 2), max(8, size.width - chip.width - 8))
        let rect = CGRect(origin: CGPoint(x: x, y: y), size: chip)
        context.fill(Capsule().path(in: rect), with: .color(Theme.accent))
        context.draw(text, at: CGPoint(x: rect.midX, y: rect.midY), anchor: .center)
    }
}
