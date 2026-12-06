import SwiftUI
import UIKit

/// "rakkeb" in Geist, where the r is a hex key with a terracotta tip. Sized from the font's real x-height and
/// stem, so the key sits on the baseline and matches the letters at any Dynamic Type size.
struct Wordmark: View {
    var size: CGFloat = 26
    @ScaledMetric(relativeTo: .title) private var scale: CGFloat = 1

    var body: some View {
        let points = size * scale
        let font = UIFont(name: Theme.Weight.semibold.geist, size: points) ?? .systemFont(ofSize: points, weight: .semibold)
        let xHeight = font.xHeight
        let stem = points * 0.14
        HStack(alignment: .firstTextBaseline, spacing: points * 0.02) {
            HexKeyR(stem: stem)
                .frame(width: xHeight * 0.98, height: xHeight)
                .alignmentGuide(.firstTextBaseline) { $0[.bottom] }
            Text("akkeb")
                .font(.custom(Theme.Weight.semibold.geist, fixedSize: points))
                .tracking(-points * 0.02)
                .foregroundStyle(Theme.ink)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Rakkeb")
    }
}

/// The hex key: a stem up from the baseline, a rounded bend, an arm to the right, and the accent tip.
private struct HexKeyR: View {
    let stem: CGFloat

    var body: some View {
        Canvas { context, size in
            let half = stem / 2
            let bend = size.height * 0.42
            let tipLength = stem * 1.5
            let armEnd = size.width - tipLength
            var key = Path()
            key.move(to: CGPoint(x: half, y: size.height))
            key.addLine(to: CGPoint(x: half, y: bend + half))
            key.addQuadCurve(to: CGPoint(x: bend + half, y: half), control: CGPoint(x: half, y: half))
            key.addLine(to: CGPoint(x: armEnd, y: half))
            context.stroke(key, with: .color(Theme.ink), style: StrokeStyle(lineWidth: stem, lineCap: .butt, lineJoin: .round))
            // the tip: a short hexagonal sleeve, slightly fatter than the key
            let top = half - stem * 0.62, bottom = half + stem * 0.62
            var tip = Path()
            tip.move(to: CGPoint(x: armEnd - 0.5, y: top))
            tip.addLine(to: CGPoint(x: armEnd + tipLength * 0.72, y: top))
            tip.addLine(to: CGPoint(x: size.width, y: half))
            tip.addLine(to: CGPoint(x: armEnd + tipLength * 0.72, y: bottom))
            tip.addLine(to: CGPoint(x: armEnd - 0.5, y: bottom))
            tip.closeSubpath()
            context.fill(tip, with: .color(Theme.accent))
        }
        .accessibilityHidden(true)
    }
}
